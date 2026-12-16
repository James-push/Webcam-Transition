// Smoke particles, flash and a synthesized whoosh sound.
const particles = [];
// Pre-rendered soft smoke puff, drawn as an image (much cheaper than a gradient per particle).
const puff = document.createElement('canvas');
puff.width = puff.height = 128;
{ const c = puff.getContext('2d'), g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(225,225,225,0.55)'); g.addColorStop(1, 'rgba(225,225,225,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128); }
let flash = 0;
const waves = [];
const WAVE_MS = 700; // how long one shockwave takes to expand

// Shockwave: an expanding ring that bends the picture (the ring area is redrawn
// slightly magnified, like refraction), with a bright edge that fades out.
let audioCtx;

export function burst(box) {
  const { x, y, w, h } = box;
  for (let i = 0; i < 90; i++) {
    const px = x + Math.random() * w, py = y + Math.random() * h;
    const cx = x + w / 2, cy = y + h / 2;
    const a = Math.atan2(py - cy, px - cx), sp = 1 + Math.random() * 4;
    particles.push({
      x: px, y: py, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.2,
      r: 20 + Math.random() * 40, life: 1, decay: 0.012 + Math.random() * 0.015,
      shade: 180 + Math.random() * 60,
    });
  }
  flash = 0.5;
  const cx = x + w / 2, cy = y + h / 2, now = performance.now();
  waves.push({ x: cx, y: cy, t0: now, strength: 1 });
  waves.push({ x: cx, y: cy, t0: now + 120, strength: 0.6 }); // softer echo
  whoosh();
}

function drawWaves(ctx) {
  const W = ctx.canvas.width, H = ctx.canvas.height, maxR = Math.hypot(W, H) * 0.75, now = performance.now();
  for (let i = waves.length - 1; i >= 0; i--) {
    const s = waves[i], t = (now - s.t0) / WAVE_MS;
    if (t < 0) continue;
    if (t >= 1) { waves.splice(i, 1); continue; }
    const e = 1 - Math.pow(1 - t, 3);          // ease-out: fast burst, slow finish
    const r = 20 + e * maxR, band = 40 + 60 * t, k = (1 - t) * s.strength;
    // Ripple: redraw the ring band of the current frame, magnified about the centre.
    ctx.save();
    ctx.beginPath();
    ctx.arc(s.x, s.y, r + band, 0, Math.PI * 2);
    ctx.arc(s.x, s.y, Math.max(0, r - band), 0, Math.PI * 2, true);
    ctx.clip();
    const z = 1 + 0.08 * k;
    ctx.translate(s.x, s.y); ctx.scale(z, z); ctx.translate(-s.x, -s.y);
    ctx.drawImage(ctx.canvas, 0, 0);
    ctx.restore();
    // Bright leading edge.
    ctx.save();
    ctx.strokeStyle = `rgba(255,255,255,${0.7 * k})`;
    ctx.lineWidth = 6 * k + 1;
    ctx.shadowColor = 'rgba(180,220,255,0.9)'; ctx.shadowBlur = 25 * k;
    ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

export function drawEffects(ctx) {
  drawWaves(ctx);
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx; p.y += p.vy; p.vx *= 0.96; p.vy *= 0.96; p.r *= 1.025; p.life -= p.decay;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    ctx.globalAlpha = p.life;
    ctx.drawImage(puff, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
  }
  ctx.globalAlpha = 1;
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${flash})`;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    flash = Math.max(0, flash - 0.08);
  }
}

function whoosh() {
  try {
    audioCtx ??= new AudioContext();
    const len = audioCtx.sampleRate * 0.6;
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    const src = audioCtx.createBufferSource(); src.buffer = buf;
    const f = audioCtx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(3000, audioCtx.currentTime);
    f.frequency.exponentialRampToValueAtTime(300, audioCtx.currentTime + 0.6);
    src.connect(f).connect(audioCtx.destination); src.start();
  } catch { /* audio is optional */ }
}
