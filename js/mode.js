// Chooses how the world is drawn: "full" (the picture as it is meant to be) or "light" (for old and small computers).
// The choice is made once, before anything is built, because most of the cost is in the materials. A change loads the page again.
const KEY = 'galleal-picture', ask = new URLSearchParams(location.search);
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
/** The name of the graphics chip, or null if this browser cannot draw in 3D. */
function chip() {
  const c = document.createElement('canvas'), gl = c.getContext('webgl2'); if (!gl) return null;
  const x = gl.getExtension('WEBGL_debug_renderer_info'), n = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); gl.getExtension('WEBGL_lose_context')?.loseContext(); return n;
}
export const GPU = chip();
/** Chips by Apple always start with the full picture, and are never asked to change it. */
export const APPLE = /apple/i.test(GPU || '') && !/intel|amd|radeon|swiftshader/i.test(GPU);
/** Chips that are known to be too slow: drawing by the processor, the small graphics parts inside Intel processors before 2020, and almost all Chromebooks. */
export function weak(gpu, agent) {
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu)) return true;
  if (/geforce|radeon (rx|pro)|\barc\b|iris/i.test(gpu)) return false;
  return /\b(u?hd) graphics\b/i.test(gpu) || /\bCrOS\b/.test(agent);
}
/** What the player chose before, if anything. */
export const CHOSEN = read();
export const LIGHT = ask.has('light') || !ask.has('full') && (CHOSEN ? CHOSEN === 'light' : !!GPU && !APPLE && weak(GPU, navigator.userAgent));
/** Keeps the choice and opens the page again. */
export function change(to) {
  try { localStorage.setItem(KEY, to); } catch { /* private window: the address keeps it */ }
  const u = new URL(location.href); u.searchParams.delete('light'); u.searchParams.delete('full'); if (read() !== to) u.searchParams.set(to, ''); location.replace(u);
}
if (!GPU) { const e = document.getElementById('play'); e.textContent = 'No 3D drawing here'; document.querySelector('.how').textContent = 'This browser cannot draw in 3D. Turn on graphics acceleration in the browser settings, then open the page again.'; }
