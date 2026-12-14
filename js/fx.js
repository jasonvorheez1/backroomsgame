// Atmosphere over the scene photo: light flicker, drifting dust, film grain, vignette, sanity warp.
const cv = document.getElementById('fx');
const ctx = cv.getContext('2d');
let light = 'Dim', sanity = 100, dust = [], flick = 0, t = 0;

export function setScene(l, s) { light = l; sanity = s; }
export function setSanity(s) { sanity = s; }

export function resize() {
  const r = cv.getBoundingClientRect();
  cv.width = Math.max(1, r.width * 0.5); cv.height = Math.max(1, r.height * 0.5);
  dust = Array.from({ length: 50 }, () => ({ x: Math.random() * cv.width, y: Math.random() * cv.height, v: 0.05 + Math.random() * 0.2, r: Math.random() * 1.2 + 0.3 }));
}
addEventListener('resize', resize);

const grain = document.createElement('canvas');
grain.width = grain.height = 128;
{
  const g = grain.getContext('2d'), d = g.createImageData(128, 128);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 22; }
  g.putImageData(d, 0, 0);
}

function frame() {
  t++;
  const w = cv.width, h = cv.height;
  ctx.clearRect(0, 0, w, h);
  // flicker
  const rate = light === 'Flickering' ? 0.06 : light === 'Emergency' ? 0.02 : light === 'Warm' ? 0.003 : 0.012;
  if (Math.random() < rate) flick = 2 + Math.floor(Math.random() * 6);
  if (flick > 0) { flick--; ctx.fillStyle = `rgba(0,0,0,${0.25 + Math.random() * 0.35})`; ctx.fillRect(0, 0, w, h); }
  if (light === 'Emergency') { ctx.fillStyle = `rgba(120,10,0,${0.06 + Math.sin(t / 40) * 0.04})`; ctx.fillRect(0, 0, w, h); }
  // dust
  ctx.fillStyle = 'rgba(255,240,200,0.35)';
  for (const p of dust) {
    p.y += p.v; p.x += Math.sin((t + p.y) / 60) * 0.1;
    if (p.y > h) { p.y = 0; p.x = Math.random() * w; }
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  // grain
  ctx.globalAlpha = 0.8;
  ctx.fillStyle = ctx.createPattern(grain, 'repeat');
  ctx.save(); ctx.translate((Math.random() * 128) | 0, (Math.random() * 128) | 0); ctx.fillRect(-128, -128, w + 256, h + 256); ctx.restore();
  ctx.globalAlpha = 1;
  // sanity: vignette tightens and pulses
  const ins = 1 - sanity / 100;
  const g = ctx.createRadialGradient(w / 2, h / 2, h * (0.45 - ins * 0.25), w / 2, h / 2, h * 0.95);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(${Math.round(ins * 60)},0,0,${0.55 + ins * 0.3 + Math.sin(t / 30) * ins * 0.1})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  requestAnimationFrame(frame);
}
resize();
requestAnimationFrame(frame);
