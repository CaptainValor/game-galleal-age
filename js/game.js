// State, save, sound, light, controls, pages and maps.
import { LIGHT, T, scene, camera, renderer, canvas, sun, hemi, U, sea, clamp, lerp, smooth, loading, reflect } from './core.js';
import { me, hots, islands, pads, lamps, step, walk, fall, floorAt, settle, onTick } from './world.js';
import { PAGES, HINTS, CREDITS } from './text.js';

const $ = id => document.getElementById(id);
/* ---------- state ---------- */
const FRESH = () => ({ v: 1, main: 0, gen: 0, sticks: [2, 2, 2, 2], grate: 0, spikes: 0, key: 0, tunnel: 0, stadium: 0, trans: 0, dark: 0, obs: 0, relay: [1, 2, 0, 3, 1, 3, 1, 0, 2, 1, 1, 3], relayOK: 0, drillP: 0, handle: 0, fix: 0, aim: 0, inten: 1, well: 0, wheel: [], disarm: 0, tri: [1, 3, 2], pump: 0, altar: 0, slots: [], ironPad: 0, wake: 0, valve: 0, cage: 0, lift: 0, ring: 0, kit: 0, sent: 0, dial: [1, 1, 1], vault: 0, book: 0, placed: 0, end: 0, pages: [], been: {}, seals: {}, met: 0, pos: null, zone: 'power' });
export const S = FRESH(); const KEY = 'galleal-age-1';
let saveOn = true;
export function save() { if (!saveOn) return; S.pos = [me.x, me.y, me.z, me.yaw, me.pitch]; S.zone = zone.id; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private window */ } window.claude?.hot?.snapshot?.(() => ({ ...S })); }
export function read() { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.v === 1) return s; } catch { /* none */ } return null; }
export function restore(s) { Object.assign(S, FRESH(), s || {}); settle(); }
export function wipe() { try { localStorage.removeItem(KEY); } catch { /* none */ } restore(null); }

/* ---------- sound: everything is synthesised ---------- */
let ac = null, master, bed = {}; export let muted = false;
const nz = () => { const b = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * .97 + (Math.random() * 2 - 1) * .03; d[i] = l * 9; } return b; };
export function audioOn() {
  if (ac) { ac.resume?.(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = muted ? 0 : .8;
    const comp = ac.createDynamicsCompressor(); master.connect(comp).connect(ac.destination); const buf = nz(); ac.noiseBuf = buf;
    const loop = (type, f, q, g) => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const a = ac.createGain(); a.gain.value = g; s.connect(b).connect(a).connect(master); s.start(0, Math.random() * 2); return { a, b }; };
    bed.sea = loop('lowpass', 520, .4, 0); bed.wind = loop('bandpass', 700, 1.6, 0); bed.deep = loop('lowpass', 130, 1, 0);
    const hum = ac.createOscillator(), hum2 = ac.createOscillator(), hg = ac.createGain(), hf = ac.createBiquadFilter(); hum.type = 'sawtooth'; hum.frequency.value = 55; hum2.type = 'triangle'; hum2.frequency.value = 82.7; hf.frequency.value = 240; hg.gain.value = 0; hum.connect(hf); hum2.connect(hf); hf.connect(hg).connect(master); hum.start(); hum2.start(); bed.hum = { a: hg };
    const rev = ac.createConvolver(), ir = ac.createBuffer(2, ac.sampleRate * 4, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); } rev.buffer = ir; const rg = ac.createGain(); rg.gain.value = .5; rev.connect(rg).connect(master); bed.rev = rev; music();
  } catch { ac = null; }
}
const tone = (f, t, d, g, type = 'sine', wet = true, bend = 1) => { if (!ac) return; const o = ac.createOscillator(), a = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (bend !== 1) o.frequency.exponentialRampToValueAtTime(f * bend, t + d); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + Math.min(.02, d * .2)); a.gain.exponentialRampToValueAtTime(.0004, t + d); o.connect(a); a.connect(master); if (wet) a.connect(bed.rev); o.start(t); o.stop(t + d + .05); };
const burst = (t, d, f, g, type = 'bandpass', f2 = f) => { if (!ac) return; const s = ac.createBufferSource(); s.buffer = ac.noiseBuf; s.loop = true; const b = ac.createBiquadFilter(), a = ac.createGain(); b.type = type; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + d); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0005, t + d); s.connect(b).connect(a); a.connect(master); a.connect(bed.rev); s.start(t, Math.random() * 2); s.stop(t + d); };
const MODES = { main: [110, 130.8, 146.8, 164.8, 196, 220, 261.6], under: [55, 58.3, 82.4, 87.3, 110, 116.5], shaft: [61.7, 65.4, 92.5, 123.5, 130.8, 185], ruin: [130.8, 164.8, 196, 246.9, 293.7, 329.6, 392] };
function music() { // slow, sparse pads: one soft note now and then
  if (!ac) return; const t = ac.currentTime + .1, set = MODES[zone.env] || MODES.main, n = zone.env === 'ruin' ? 3 : 2;
  for (let i = 0; i < n; i++) { const f = set[Math.random() * set.length | 0], d = 7 + Math.random() * 6, s = t + i * (.6 + Math.random() * 2), o = ac.createOscillator(), o2 = ac.createOscillator(), a = ac.createGain(), lp = ac.createBiquadFilter(); o.type = 'triangle'; o2.type = 'sine'; o.frequency.value = f; o2.frequency.value = f * 2.003; lp.frequency.value = 900; a.gain.setValueAtTime(0, s); a.gain.linearRampToValueAtTime(.035, s + d * .4); a.gain.linearRampToValueAtTime(0, s + d); o.connect(lp); o2.connect(lp); lp.connect(a); a.connect(master); a.connect(bed.rev); o.start(s); o2.start(s); o.stop(s + d + .1); o2.stop(s + d + .1); }
  setTimeout(music, 7000 + Math.random() * 9000);
}
export const sfx = n => { if (!ac) return; const t = ac.currentTime + .01; ({
  click: () => { burst(t, .05, 2400, .5); tone(210, t, .09, .12, 'square', false); }, lever: () => { burst(t, .09, 900, .8); tone(95, t, .22, .3, 'triangle'); burst(t + .16, .1, 1500, .6); tone(140, t + .16, .2, .2, 'triangle'); },
  clunk: () => { tone(62, t, .5, .5, 'triangle', true, .6); burst(t, .18, 420, 1, 'lowpass'); }, stone: () => { burst(t, 2.4, 170, 1.6, 'lowpass', 90); tone(41, t, 2.2, .3, 'triangle'); tone(58, t + 2.1, .5, .4, 'triangle', true, .7); },
  page: () => { burst(t, .16, 3800, .25, 'highpass'); burst(t + .1, .18, 3000, .2, 'highpass'); }, dead: () => { tone(92, t, .25, .25, 'square', false, .7); burst(t, .1, 700, .5); },
  chime: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, t + i * .11, 1.8, .07)), start: () => { tone(40, t, 3, .4, 'sawtooth', true, 2.4); burst(t, 2.6, 160, .8, 'lowpass', 900); },
  link: () => { burst(t, 2.6, 300, .8, 'bandpass', 2600); [98, 147, 196, 294].forEach((f, i) => tone(f, t + i * .1, 3.4, .1, 'triangle', true, 1.5)); }, beam: () => { tone(330, t, 1.6, .12, 'sawtooth', true, .5); burst(t, 1.7, 2600, .5); }, boom: () => { tone(48, t, 2, .7, 'triangle', true, .5); burst(t, 1.6, 300, 1.6, 'lowpass', 70); },
  cry: () => { for (const [d, f] of [[0, 1250], [.22, 1480], [.5, 1120]]) tone(f, t + d, .42, .022, 'sine', true, .74); burst(t, .5, 900, .05, 'bandpass', 1500); }, skitter: () => { for (let i = 0; i < 9; i++) burst(t + i * .055 + Math.random() * .02, .03, 2600 + Math.random() * 900, .035); }, deep: () => { tone(58, t, 5, .20, 'sine', true, 1.7); tone(87, t + 1.4, 4.5, .09, 'triangle', true, .62); burst(t, 2.2, 900, .10, 'bandpass', 380); },
  hiss: () => burst(t, 1.4, 4000, .35, 'highpass'), splash: () => { burst(t, .8, 1200, .7, 'bandpass', 400); tone(300, t, .3, .08, 'sine', true, .4); }, voice: () => { tone(70, t, 1.6, .2, 'sawtooth', true, .85); tone(74, t, 1.6, .15, 'sawtooth', true, .8); burst(t, 1.4, 260, .5, 'bandpass', 180); },
  hurt: () => { burst(t, .3, 1800, 1); tone(60, t, 1.4, .5, 'sawtooth', true, .5); }, rise: () => { burst(t, 7, 120, 1.8, 'lowpass', 220); tone(33, t, 7, .45, 'triangle', true, 1.4); for (let i = 0; i < 9; i++) tone(50 + Math.random() * 30, t + 1 + i * .7, .6, .35, 'triangle', true, .6); }, whoosh: () => burst(t, 1.1, 300, .7, 'bandpass', 1400), foot: () => burst(t, .06, 500 + Math.random() * 400, .13, 'lowpass'),
}[n] || (() => {}))(); };
export function mute(v = !muted) { muted = v; if (master) master.gain.value = muted ? 0 : .8; $('snd').textContent = muted ? 'Sound off' : 'Sound on'; $('snd').setAttribute('aria-pressed', !muted); }

/* ---------- places and light ---------- */
const C = h => new T.Color(h);
const E = (o) => ({ az: 2.4, el: .5, zen: C(0x4c86ad), hor: C(0xcfdcd6), glow: C(0xffe0ae), sea: C(0x12505c), cloud: .7, si: 3.1, sc: C(0xffe3bd), hi: 1.05, hs: C(0xbcd8e6), hg: C(0x7d6a50), fog: .0021, exp: .95, seaOn: 1, ...o });
const ENV = {
  dawn: E({}), noon: E({ az: 1.5, el: .8, zen: C(0x3a7cad), hor: C(0xd5e3df), si: 3.4 }), gold: E({ az: -.7, el: .34, zen: C(0x5a7da0), hor: C(0xf0cda0), glow: C(0xffb066), sc: C(0xffc88a), sea: C(0x1d4a58), hs: C(0xc5c9d6) }),
  under: E({ zen: C(0x05080a), hor: C(0x0b1013), glow: C(0), si: 0, hi: 2.6, hs: C(0x7fa3ad), hg: C(0x7a553a), fog: .008, exp: 1.3, cloud: 0, seaOn: 0 }),
  shaft: E({ az: 1.2, el: 1.45, zen: C(0x31525a), hor: C(0x0c1a1e), glow: C(0x9fd0d0), sc: C(0xcfe6e0), si: 2.4, hi: 2.1, hs: C(0xa9cdcc), hg: C(0x4f5a50), fog: .008, exp: 1.35, cloud: 0, seaOn: 0 }),
  ruin: E({ az: -.112, el: .035, zen: C(0x3f4c78), hor: C(0xf2a35e), glow: C(0xff7a35), sc: C(0xff9a55), si: 3.4, hi: 1.7, hs: C(0xb7a6c6), hg: C(0x9a6a50), sea: C(0x3a3350), cloud: 1, fog: .0016, exp: 1.02 }),
};
/** id, name, group of light, island whose local coordinates it uses, and map offset. */
export const ZONES = { power: { env: 'main', name: 'Island of Power', map: 'map_power' }, green: { env: 'main', name: 'Greenrock Island', map: 'map_green' }, iron: { env: 'main', name: 'Iron Island', map: 'map_iron' }, under: { env: 'under', name: 'Iron Island, below the sea', map: 'map_under', isl: 'iron', off: [-40, 2] }, spiral: { env: 'main', name: 'Observatory Island', map: 'spiral', sketch: 1 }, shaft: { env: 'shaft', name: 'Inside the Spiral', map: 'shaft', sketch: 1 }, ruin: { env: 'ruin', name: 'The Ruin Age', map: 'lastlook', sketch: 1 } };
export const zone = { id: 'power', env: 'main' };
/** The light picture has no light from the sky picture, so the plain sky light must be stronger. */
const AMBIENT = { main: 1.55, under: 1, shaft: 1.3, ruin: 1.4 };
const cur = Object.fromEntries(Object.entries(ENV.dawn).map(([k, v]) => [k, v.isColor ? v.clone() : v]));
const day = () => S.kit ? ENV.gold : S.well ? ENV.noon : ENV.dawn;
function light(dt, snap) {
  const e = zone.env === 'main' ? day() : ENV[zone.env], k = snap ? 1 : 1 - Math.exp(-dt * .9);
  for (const q in e) if (e[q].isColor) cur[q].lerp(e[q], k); else cur[q] = lerp(cur[q], e[q], k);
  const c = Math.cos(cur.el), d = U.uSun.value.set(Math.sin(cur.az) * c, Math.sin(cur.el), -Math.cos(cur.az) * c);
  U.uZen.value.copy(cur.zen); U.uHor.value.copy(cur.hor); U.uGlow.value.copy(cur.glow); U.uSea.value.copy(cur.sea); U.uCloud.value = cur.cloud;
  sun.color.copy(cur.sc); sun.intensity = cur.si; hemi.intensity = cur.hi * (LIGHT ? AMBIENT[zone.env] : 1); hemi.color.copy(cur.hs); hemi.groundColor.copy(cur.hg); scene.fog.color.copy(cur.hor); scene.fog.density = cur.fog; renderer.toneMappingExposure = cur.exp;
  const sx = Math.round(camera.position.x / 2) * 2, sz = Math.round(camera.position.z / 2) * 2, y = Math.max(0, me.y); sun.target.position.set(sx, y, sz); sun.position.set(sx + d.x * 120, y + d.y * 120, sz + d.z * 120); sun.castShadow = LIGHT || cur.si > .3; /* in the light picture this never changes: a change would build all shaders again */
}
let refl = 0; const mirror = () => { reflect(zone.env === 'main' ? .6 : zone.env === 'ruin' ? .5 : .35); refl = 0; };
export function enter(id, snap = false) {
  const z = ZONES[id]; if (zone.id === id && !snap) return; const old = zone.env; zone.id = id; zone.env = z.env;
  for (const [n, i] of Object.entries(islands)) i.group.visible = (z.env === 'main' && i.realm === 'main') || i.realm === z.env || (z.env === 'under' && n === 'iron');
  sea.visible = z.env === 'main' || z.env === 'ruin'; if (snap || (old !== z.env && (z.env === 'shaft' || z.env === 'ruin' || old === 'shaft' || old === 'ruin'))) light(0, true);
  if (snap || old !== z.env) mirror();
  if (!S.been[id]) { S.been[id] = 1; $('place').textContent = z.name; $('place').classList.remove('go'); void $('place').offsetWidth; $('place').classList.add('go'); }
}
const near = (n, r = 62) => { const i = islands[n]; return i && Math.max(Math.abs(me.x - i.ox), Math.abs(me.z - i.oz)) < r; };
function whichZone() { if (zone.env === 'shaft' || zone.env === 'ruin') return zone.id; if (near('iron')) return me.y < -1.2 ? 'under' : 'iron'; if (near('green', 56)) return 'green'; if (islands.spiral && Math.hypot(me.x - islands.spiral.ox, me.z - islands.spiral.oz) < 32) return 'spiral'; return near('power', 60) ? 'power' : zone.id; }

const lantern = new T.PointLight(0xffd9a6, 0, 17, 1.25); scene.add(lantern);
/* a small pool of point lights follows the nearest lamps */
const pool = Array.from({ length: LIGHT ? 5 : 8 }, () => { const l = new T.PointLight(0xffffff, 0, 10, 1.6); scene.add(l); return l; });
function lights(dt, t) {
  camera.position.y; const c = camera.position, list = [], deep = zone.env === 'under'; if (deep) { lantern.position.copy(c); lantern.position.y += .3; } lantern.intensity = deep ? 9 : 0; for (const l of lamps) { const g = l.on ? (l.on() ? 1 : 0) : 1; l.k = lerp(l.k, g, 1 - Math.exp(-dt * 4)); const f = l.flame ? .85 + .15 * Math.sin(t * 9 + l.seed) + .1 * Math.sin(t * 23 + l.seed * 3) : 1; l.v = l.k * f; if (l.mt) { l.mt.emissiveIntensity = l.v * (l.flame ? 1.7 : 3); if (l.flame) { l.b.scale.set(1, .85 + f * .3, 1); l.b.visible = l.k > .03; } } if (l.k > .02 && (l.realm === 'main' ? zone.env === 'main' || zone.env === 'under' : l.realm === zone.env)) list.push([((l.x - c.x) ** 2 + ((l.y - c.y) * 1.8) ** 2 + (l.z - c.z) ** 2) * 13 / (l.i + 2), l]); }
  list.sort((a, b) => a[0] - b[0]); pool.forEach((p, i) => { const q = list[i]; if (!q || q[0] > 1600) { p.intensity = 0; return; } const l = q[1]; p.position.set(l.x, l.y + .05, l.z); p.color.copy(l.color); p.distance = zone.env === 'under' ? l.r * 1.5 : l.r; p.intensity = l.i * (zone.env === 'under' ? 1.7 : 1) * l.v * smooth(1600, 700, q[0]); });
}

/* ---------- messages, pages, maps ---------- */
let sayT = 0; export function say(t, sec = 0) { const e = $('say'); e.textContent = t; e.classList.add('on'); sayT = performance.now() + 1000 * (sec || clamp(1.8 + t.length * .055, 3, 9)); }
export function gotPage(id, open = true) { if (!S.pages.includes(id)) S.pages.push(id); if (open) showPage(id); save(); }
let dlg = null; const opener = [];
function openDlg(id) { closeDlg(); dlg = $(id); dlg.hidden = false; keys.clear(); auto = null; sfx('page'); dlg.querySelector('.x')?.focus({ preventScroll: true }); }
export const openDest = () => openDlg('dest'); export const openSlow = () => openDlg('slow'); export const unlock = () => lock(false); export const relock = () => lock(true);
export function closeDlg() { if (dlg) { dlg.hidden = true; dlg = null; canvas.focus({ preventScroll: true }); opener.pop()?.(); } }
const tabs = (host, list, cur, pick) => host.replaceChildren(...list.map(([id, name]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.className = 'tab'; b.setAttribute('aria-pressed', id === cur); b.onclick = () => { sfx('page'); pick(id); }; return b; }));
export function showPage(id) {
  if (!S.pages.length) { say('Your satchel is empty. There is a journal near the place where you arrived.'); return; }
  id = id || S.pages[S.pages.length - 1]; const p = PAGES[id]; if (!dlg || dlg.id !== 'book') openDlg('book'); $('btitle').textContent = p.title;
  const im = $('bimg'); im.hidden = !p.img; if (p.img) { im.src = p.img; im.alt = p.alt || p.title; } const tx = $('btext'); tx.replaceChildren(...(p.text || []).map(t => { const e = document.createElement('p'); e.textContent = t; return e; })); tx.className = p.img ? 'typed' : 'hand';
  if (p.nums) { const d = document.createElement('div'); d.className = 'nums'; p.nums.forEach(n => { const i = new Image(); i.src = `ink/n${n}.png`; i.alt = 'A number in the island script'; d.append(i); }); tx.children[p.at ?? 0]?.after(d); }
  $('bmode').hidden = !p.img || !p.text; const m = v => { im.hidden = v || !p.img; tx.hidden = !v && !!p.img; $('bmode').textContent = v ? 'Show the page' : 'Read as text'; $('bmode').onclick = () => m(!v); }; m(!p.img); $('book').querySelector('.sheet').scrollTop = 0;
  tabs($('btabs'), S.pages.map(q => [q, PAGES[q].tab]), id, showPage);
}
let mapZone = 'power';
export function showMap(id) {
  mapZone = id || zone.id; if (!dlg || dlg.id !== 'chart') openDlg('chart'); const z = ZONES[mapZone], open = S.seals[mapZone] || z.sketch; $('ctitle').textContent = z.name; $('cimg').src = `scans/${z.map}.jpg`; $('cimg').alt = `Pencil drawing: ${z.name}`; $('cwrap').classList.toggle('sealed', !open); $('seal').hidden = !!open;
  $('seal').onclick = () => { S.seals[mapZone] = 1; sfx('page'); showMap(mapZone); }; tabs($('ctabs'), Object.keys(ZONES).filter(k => S.been[k]).map(k => [k, ZONES[k].name.replace('Iron Island, below the sea', 'Below Iron Island')]), mapZone, showMap); dot();
}
function dot() { const z = ZONES[mapZone], i = islands[z.isl || mapZone], d = $('dot'), on = mapZone === zone.id && !z.sketch && i && !$('chart').hidden && S.seals[mapZone]; d.hidden = !on; if (!on) return; const o = z.off || [0, 0]; const px = (me.x - i.ox) * 10 + 504 + o[0], py = (me.z - i.oz) * 10 + 389 + o[1]; d.style.left = px / 1008 * 100 + '%'; d.style.top = py / (z.map === 'map_power' ? 780 : 778) * 100 + '%'; d.style.transform = `translate(-50%,-50%) rotate(${-me.yaw}rad)`; }
let hintK = '', hintN = 0; export function hint() { const h = HINTS.find(h => !h.done(S)); if (!h) return; if (hintK !== h.id) { hintK = h.id; hintN = 0; } openDlg('hints'); const show = () => { $('hlist').replaceChildren(...h.tips.slice(0, hintN + 1).map(t => { const e = document.createElement('p'); e.textContent = t; return e; })); $('hmore').hidden = hintN >= h.tips.length - 1; }; $('hmore').onclick = () => { hintN++; show(); }; show(); }
export function bag() { const L = []; if (S.key && !S.tunnel) L.push('Iron key'); if (S.handle && !S.fix) L.push('Broken lever'); if (S.kit && !S.sent) L.push('Writing kit'); if (S.book && !S.placed) L.push('D’ni City book'); $('bag').textContent = L.join('  ·  '); $('bag').hidden = !L.length; }

/* ---------- fades, travel ---------- */
export const wait = s => new Promise(r => setTimeout(r, s * 1000)); export let locked = false; const lock = v => { locked = v; if (v) { auto = null; keys.clear(); } };
const fade = (c, on, s) => { const f = $('fade'); f.style.transitionDuration = s + 's'; f.style.background = c; f.style.opacity = on ? 1 : 0; return wait(s); };
export function put(x, z, y, yaw, pitch = 0) { me.x = x; me.z = z; me.y = me.ground = y; me.vy = 0; if (yaw !== undefined) me.yaw = yaw; me.pitch = pitch; }
export const putAt = (isl, x, z, y, yaw, pitch) => put(x + islands[isl].ox, z + islands[isl].oz, y, yaw, pitch);
/** Animates a value from 0 to 1 over s seconds. */
export const run = (s, f) => new Promise(r => { let t = 0; const q = dt => { if (!q.on) return; t += dt; f(Math.min(1, t / s)); if (t >= s) { q.on = false; r(); } }; q.on = true; onTick(q); });
export async function transit(from, to) {
  if (locked) return; const A = pads[from], B = pads[to]; lock(true); sfx('start'); const x0 = me.x, z0 = me.z, cx = A.x + A.isl.ox, cz = A.z + A.isl.oz; await run(1.8, t => { const k = smooth(0, 1, t); A.set(k); me.x = lerp(x0, cx, k); me.z = lerp(z0, cz, k); }); sfx('link'); await fade('#fff3da', 1, .8);
  A.set(0); B.set(1); put(B.x + B.isl.ox, B.z + B.isl.oz, B.y + B.top + (B.sink ? B.sink() : 0) + .1, B.face); enter(B.zone, zone.env !== ZONES[B.zone].env); await wait(.15); fade('#fff3da', 0, .9); await run(1.7, t => B.set(1 - smooth(0, 1, t))); lock(false); save();
}
export async function link(z, isl, x, zz, y, yaw, pitch, col = '#000') { if (locked) return; lock(true); closeDlg(); sfx('link'); await fade(col, 1, 1.1); enter(z, true); putAt(isl, x, zz, y, yaw, pitch); await wait(.4); fade(col, 0, 1.4); lock(false); save(); }
export async function blackout(msg, isl, x, z, y, yaw) { if (locked) return; lock(true); sfx('hurt'); await fade('#4a0705', 1, .25); putAt(isl, x, z, y, yaw); await wait(1.3); fade('#4a0705', 0, 1.6); lock(false); say(msg); }
/** Moves the walker along local points: ladders and similar. */
export async function climb(isl, pts, s, look) { if (locked) return; lock(true); const o = islands[isl], p = [[me.x - o.ox, me.y, me.z - o.oz], ...pts], y0 = me.yaw, p0 = me.pitch; await run(s, t => { const q = t * (p.length - 1), i = Math.min(p.length - 2, q | 0), f = smooth(0, 1, q - i) * .5 + (q - i) * .5; me.x = lerp(p[i][0], p[i + 1][0], f) + o.ox; me.y = me.ground = lerp(p[i][1], p[i + 1][1], f); me.z = lerp(p[i][2], p[i + 1][2], f) + o.oz; if (look) { me.yaw = lerp(y0, y0 + Math.atan2(Math.sin(look[0] - y0), Math.cos(look[0] - y0)), smooth(0, .3, t)); me.pitch = lerp(p0, look[1], smooth(0, .3, t)); } if ((t * p.length * 5 | 0) !== climb.k) { climb.k = t * p.length * 5 | 0; sfx('foot'); } }); lock(false); save(); }

/* ---------- the drawings, held up against the world ---------- */
export const views = []; let held = null; const vcam = { p: new T.Vector3(), y: 0, i: 0, f: 62, k: 0 };
export function hold(v = null) { document.body.classList.toggle("held", !!v);
  if (held) { held = null; $('sk').classList.remove('on'); $('skbar').hidden = true; lock(false); return; }
  v = v || views.find(nearView); if (!v || locked) return; held = v; lock(true); sfx('page'); $('sk').src = `scans/${v.img}.jpg`; $('skr').value = 70; $('sk').style.opacity = .7; $('skbar').hidden = false; $('sk').classList.add('on'); layoutSketch(); S.seen = { ...S.seen, [v.id]: 1 };
}
const nearView = v => v.env === zone.env && (!v.when || v.when()) && Math.hypot(me.x - v.x, me.z - v.z) < (v.r || 2.4) && Math.abs(me.y - v.y) < 3;
function layoutSketch() { if (!held) return; const W = innerWidth, H = innerHeight, a = held.w / held.h, h = Math.min(H, W / a); Object.assign($('sk').style, { width: h * a + 'px', height: h + 'px' }); held.fit = h / H; }

/* ---------- controls ---------- */
export const keys = new Set(); let auto = null, ptr = null, mouse = new T.Vector2(9, 9), hov = null, playing = false, stickV = [0, 0]; const ray = new T.Raycaster();
export const busy = () => locked || !!dlg || !playing;
export const start = () => { playing = true; };
function pick(x, y) { ray.setFromCamera(mouse.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera); ray.far = 9; const h = ray.intersectObjects(hots.filter(o => { for (let p = o; p; p = p.parent) if (p.visible === false && p !== o) return false; const q = o.userData.hot; return !q.when || q.when(); }), true); for (const i of h) { let o = i.object; while (o && !o.userData.hot) o = o.parent; if (o && i.distance <= o.userData.hot.range) return o; } return null; }
const lab = (o, x, y) => { const e = $('tip'); if (!o) { e.classList.remove('on'); canvas.style.cursor = ''; return; } e.textContent = typeof o.userData.hot.label === 'function' ? o.userData.hot.label() : o.userData.hot.label; e.classList.add('on'); e.style.transform = `translate(${clamp(x, 70, innerWidth - 70)}px,${clamp(y - 38, 10, innerHeight - 40)}px) translateX(-50%)`; canvas.style.cursor = 'pointer'; };
const use = o => { o.userData.hot.fn(o); bag(); save(); };
canvas.addEventListener('pointerdown', e => { if (busy()) return; canvas.setPointerCapture(e.pointerId); ptr = { x: e.clientX, y: e.clientY, d: 0, id: e.pointerId }; canvas.focus({ preventScroll: true }); audioOn(); });
canvas.addEventListener('pointermove', e => { if (ptr && ptr.id === e.pointerId) { const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y; ptr.d += Math.abs(dx) + Math.abs(dy); if (ptr.d > 6 && !locked) { const k = .0042 * (e.pointerType === 'touch' ? 1.4 : 1); me.yaw -= dx * k; me.pitch = clamp(me.pitch - dy * k, -1.45, 1.35); lab(null); } ptr.x = e.clientX; ptr.y = e.clientY; } else if (!busy() && e.pointerType === 'mouse') { hov = [e.clientX, e.clientY]; } });
canvas.addEventListener('pointerup', e => { if (!ptr || ptr.id !== e.pointerId) return; const d = ptr.d; ptr = null; if (d > 9 || busy()) return; const o = pick(e.clientX, e.clientY); if (o) { use(o); return; } // no machine there: walk to that spot
  ray.setFromCamera(mouse, camera); const a = ray.ray.origin, b = ray.ray.direction; for (let t = .5; t < 38; t += .2) { const x = a.x + b.x * t, y = a.y + b.y * t, z = a.z + b.z * t, f = floorAt(x, z, y + .3); if (f && f[0] >= y - .12) { auto = [x, z, performance.now() + 9000]; const g = $('go'); g.style.left = e.clientX + 'px'; g.style.top = e.clientY + 'px'; g.classList.remove('on'); void g.offsetWidth; g.classList.add('on'); break; } } });
canvas.addEventListener('pointercancel', () => { ptr = null; });
const K = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', KeyD: 'r', ArrowLeft: 'tl', ArrowRight: 'tr', KeyQ: 'tl', ShiftLeft: 'run', ShiftRight: 'run' };
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (e.code === 'Escape') { if (dlg) closeDlg(); else if (held) hold(); return; } if (!playing) return; if (dlg) { if (e.code === 'KeyM' && dlg.id === 'chart' || e.code === 'KeyJ' && dlg.id === 'book') closeDlg(); return; }
  if (e.code === 'KeyV') { hold(); return; } if (locked) return; if (e.code === 'KeyJ') showPage(); else if (e.code === 'KeyM') showMap(); else if (e.code === 'KeyH') hint(); else if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space') { if (document.activeElement !== canvas && document.activeElement !== document.body) return; const o = pick(innerWidth / 2, innerHeight / 2); if (o) use(o); e.preventDefault(); } else if (K[e.code]) { keys.add(K[e.code]); auto = null; e.preventDefault(); } });
addEventListener('keyup', e => { if (K[e.code]) keys.delete(K[e.code]); }); addEventListener('blur', () => keys.clear());
{ const s = $('stick'), k = $('knob'); let id = null; const mv = e => { const r = s.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stickV = [x, y]; k.style.transform = `translate(${x * 34}px,${y * 34}px)`; }; s.addEventListener('pointerdown', e => { id = e.pointerId; s.setPointerCapture(id); audioOn(); mv(e); }); s.addEventListener('pointermove', e => { if (e.pointerId === id) mv(e); }); const up = () => { id = null; stickV = [0, 0]; k.style.transform = ''; }; s.addEventListener('pointerup', up); s.addEventListener('pointercancel', up); }
for (const b of document.querySelectorAll('.x')) b.onclick = closeDlg; $('jb').onclick = () => { if (!busy()) showPage(); }; $('mb').onclick = () => { if (!busy()) showMap(); }; $('hb').onclick = () => { if (!busy()) hint(); }; $('snd').onclick = () => { audioOn(); mute(); }; $('eye').onclick = () => hold(); $('skx').onclick = () => hold(); $('skr').oninput = e => { $('sk').style.opacity = e.target.value / 100; };
const size = () => { const w = innerWidth, h = innerHeight; camera.aspect = w / h; layoutSketch(); }; addEventListener('resize', size); size();

/* ---------- frame ---------- */
let bob = 0, foot = 0, saveT = 0, pinned = null; export const pin = p => { pinned = p; };
export function frame(dt, t) {
  U.uTime.value = t; step(dt, t); let mv = 0;
  if (!busy()) {
    let f = (keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0) - stickV[1], s = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0) + stickV[0]; me.yaw += ((keys.has('tl') ? 1 : 0) - (keys.has('tr') ? 1 : 0)) * dt * 1.9; let v = 4.3 * (keys.has('run') ? 1.8 : 1);
    if (auto && !f && !s) { const dx = auto[0] - me.x, dz = auto[1] - me.z, d = Math.hypot(dx, dz); if (d < .35 || performance.now() > auto[2]) auto = null; else { const k = Math.min(v * 1.15 * dt, d) / d; mv = walk(dx * k, dz * k); if (mv < v * dt * .12) { if ((auto[3] = (auto[3] || 0) + 1) > 8) auto = null; } } }
    else { const l = Math.hypot(f, s); if (l > .05) { const k = v * dt * Math.min(1, l) / l, c = Math.cos(me.yaw), q = Math.sin(me.yaw); mv = walk((-q * f + c * s) * k, (-c * f - q * s) * k); } } fall(dt); const z = whichZone(); if (z !== zone.id) enter(z);
  }
  const dy0 = day(); if (dy0 !== frame.d) { frame.d = dy0; refl = 5; } if (refl > 0 && (refl -= dt) <= 0 && zone.env === 'main') mirror(); bob += mv; if (bob - foot > 1.9) { foot = bob; sfx('foot'); } light(dt); lights(dt, t);
  const e = vcam; e.k = clamp(e.k + (held ? dt : -dt) / 1.1); const k = smooth(0, 1, e.k), v = held || e.v; if (held) e.v = held; const y = me.y + me.eye + Math.sin(bob * 3.3) * .028; let fov = innerWidth < innerHeight ? 74 : 62;
  camera.position.set(me.x, y, me.z); camera.rotation.set(me.pitch, me.yaw, 0, 'YXZ');
  if (v && k > 0) { const a = Math.atan2(Math.sin(v.yaw - me.yaw), Math.cos(v.yaw - me.yaw)); camera.position.lerp(new T.Vector3(v.ex ?? v.x, v.ey, v.ez ?? v.z), k); camera.rotation.set(lerp(me.pitch, v.pitch, k), me.yaw + a * k, (v.roll || 0) * k, 'YXZ'); fov = lerp(fov, 2 * Math.atan(Math.tan(v.fov * Math.PI / 360) / (v.fit || 1)) * 180 / Math.PI, k); }
  if (pinned) { camera.position.set(...pinned.p); camera.rotation.set(pinned.r[0], pinned.r[1], 0, 'YXZ'); fov = pinned.f || fov; } if (camera.fov !== fov || size.a !== camera.aspect) { camera.fov = fov; size.a = camera.aspect; camera.updateProjectionMatrix(); }
  if (hov && !busy() && !ptr) { if (!LIGHT || (frame.k = (frame.k | 0) + 1) % 5 === 0) { camera.updateMatrixWorld(); lab(pick(hov[0], hov[1]), hov[0], hov[1]); } } else if (busy()) lab(null); $('eye').hidden = !!held || busy() || !views.some(nearView); if (sayT && performance.now() > sayT) { $('say').classList.remove('on'); sayT = 0; } if (!$('chart').hidden) dot();
  if (ac) { const g = (n, q) => { bed[n].a.gain.value = lerp(bed[n].a.gain.value, q, .03); }, m = zone.env === 'main' || zone.env === 'ruin'; g('sea', m ? .16 + .05 * Math.sin(t * .4) : .02); g('wind', zone.id === 'spiral' ? .05 + me.y * .002 : zone.env === 'shaft' ? .06 : .025); g('deep', zone.env === 'under' || zone.env === 'shaft' ? .5 : .06); g('hum', clamp(hum(), 0, 1) * .07); }
  if ((saveT += dt) > 5 && playing && !locked) { saveT = 0; save(); }
}
const humSrc = []; export const hums = (isl, x, z, r, on) => humSrc.push({ x: x + isl.ox, z: z + isl.oz, r, on }); const hum = () => humSrc.reduce((s, h) => s + (h.on() ? smooth(h.r, 0, Math.hypot(me.x - h.x, me.z - h.z)) : 0), 0);
export { T };
