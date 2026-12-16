// Rule-based hand-sign classifier on MediaPipe 21-point hand landmarks.
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// A finger is extended if its tip is clearly farther from the wrist than its PIP joint.
function fingers(lm) {
  const w = lm[0];
  const ext = (tip, pip) => dist(lm[tip], w) > dist(lm[pip], w) * 1.15;
  return { index: ext(8, 6), middle: ext(12, 10), ring: ext(16, 14), pinky: ext(20, 18) };
}

const isSeal = (f) => f.index && f.middle && !f.ring && !f.pinky;
const isOpen = (f) => f.index && f.middle && f.ring && f.pinky;

// ---- Custom recorded poses ----
// A pose = every hand's 21 points, sorted left→right, relative to the wrists' centre
// and scaled by hand size, so it works wherever you stand and at any distance.
// Each recorded pose keeps many samples (~1.5 s of frames) and we match the closest one.
export const MATCH_THRESHOLD = 0.4; // lower = stricter (pose must look more like the recording)
export const HOLD_MS = 250;         // how long the pose must be held before it fires
const FINGER_PENALTY = 0.25;        // added per finger that is up/down differently
const raw = JSON.parse(localStorage.getItem('poseTemplates') || '{}');
const templates = {};
for (const k in raw) templates[k] = typeof raw[k][0][0][0] === 'number' ? [raw[k]] : raw[k]; // old single-sample format

function normalize(hands) {
  const hs = [...hands].sort((a, b) => a[0].x - b[0].x);
  const cx = hs.reduce((s, h) => s + h[0].x, 0) / hs.length;
  const cy = hs.reduce((s, h) => s + h[0].y, 0) / hs.length;
  const size = hs.reduce((s, h) => s + dist(h[0], h[9]), 0) / hs.length || 1;
  return hs.map((h) => h.map((p) => [(p.x - cx) / size, (p.y - cy) / size]));
}
const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// Up/down state of the 4 fingers, from normalized points.
const fingerBits = (h) => [[8, 6], [12, 10], [16, 14], [20, 18]].map(([t, p]) => d2(h[t], h[0]) > d2(h[p], h[0]) * 1.15);

function sampleScore(n, t) {
  let sum = 0, count = 0, pen = 0;
  n.forEach((h, i) => {
    h.forEach((p, j) => { sum += d2(p, t[i][j]); count++; });
    const a = fingerBits(h), b = fingerBits(t[i]);
    for (let k = 0; k < 4; k++) if (a[k] !== b[k]) pen += FINGER_PENALTY;
  });
  return sum / count + pen;
}

// samples: array of frames, each frame = array of hands (landmark lists)
export function recordPose(name, samples) {
  const ok = samples.filter((s) => s && s.length > 0);
  if (ok.length < 3) return 0;
  // keep the hand count seen most often
  const counts = {}; ok.forEach((s) => (counts[s.length] = (counts[s.length] || 0) + 1));
  const n = +Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
  templates[name] = ok.filter((s) => s.length === n).map(normalize);
  localStorage.setItem('poseTemplates', JSON.stringify(templates));
  return n;
}
export function clearPoses() { for (const k in templates) delete templates[k]; localStorage.removeItem('poseTemplates'); }
export const hasPose = (name) => !!templates[name];

// Distance to the closest recorded sample (Infinity if hand count differs).
export function poseScore(name, hands) {
  const ts = templates[name];
  if (!ts || !hands || hands.length !== ts[0].length) return Infinity;
  const n = normalize(hands);
  let best = Infinity;
  for (const t of ts) best = Math.min(best, sampleScore(n, t));
  return best;
}

// Is the hand(s) showing sign `want` ('vanish' | 'appear')? Only the sign that
// matters right now is checked, so the two can't be confused with each other.
export function matches(want, hands) {
  if (!hands || hands.length === 0) return false;
  if (hasPose(want)) return poseScore(want, hands) < MATCH_THRESHOLD;
  const fs = hands.map(fingers);
  if (want === 'vanish') {
    if (hands.length !== 2 || !fs.every(isSeal)) return false;
    return dist(hands[0][9], hands[1][9]) < dist(hands[0][0], hands[0][9]) * 2.2;
  }
  return fs.some(isOpen);
}

// Fires once the sign has been held continuously for HOLD_MS (at least 4 frames).
// One stray missed frame is forgiven. After firing it waits until the sign is released.
export class Voter {
  constructor() { this.start = 0; this.frames = 0; this.misses = 0; this.latched = false; }
  reset() { this.frames = 0; this.misses = 0; this.latched = true; }
  push(hit, now) {
    if (this.latched) {
      if (hit) this.misses = 0; else if (++this.misses >= 3) { this.latched = false; this.misses = 0; }
      return false;
    }
    if (hit) { if (this.frames === 0) this.start = now; this.frames++; this.misses = 0; }
    else if (++this.misses > 1) { this.frames = 0; this.misses = 0; }
    if (this.frames >= 4 && now - this.start >= HOLD_MS) { this.latched = true; this.frames = 0; return true; }
    return false;
  }
}
