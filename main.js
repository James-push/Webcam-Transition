import { FilesetResolver, HandLandmarker, ImageSegmenter } from
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';
import { matches, Voter, recordPose, clearPoses, hasPose, poseScore } from './gestures.js';
import { burst, drawEffects } from './effects.js';

const $ = (id) => document.getElementById(id);
// Call mode for OBS → Teams/Zoom: open with ?obs
const CALL_MODE = new URLSearchParams(location.search).has('obs');
if (CALL_MODE) document.body.classList.add('obs');
const video = $('video'), out = $('out'), ctx = out.getContext('2d');
const mk = () => document.createElement('canvas');
const plate = mk(), person = mk(), maskC = mk(), invC = mk();
const TRANSITION_MS = 400, COOLDOWN_MS = 1000;

let state = 'VISIBLE', tStart = 0, lastTrigger = 0, bbox = null;
let maskImg, invImg;
const voter = new Voter();
let recording = null, frameNo = 0, lastVideoTime = -1;

const setMsg = (t) => { $('msg').textContent = t; };

async function init() {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 960, height: 540, frameRate: { ideal: 60 } } });
  video.srcObject = stream; await video.play();
  const W = video.videoWidth, H = video.videoHeight;
  for (const c of [out, plate, person]) { c.width = W; c.height = H; }

  const files = await FilesetResolver.forVisionTasks(
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
  const hands = await HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', delegate: 'GPU' },
    runningMode: 'VIDEO', numHands: 2,
  });
  const seg = await ImageSegmenter.createFromOptions(files, {
    baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite', delegate: 'GPU' },
    runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false,
  });

  setupBgImage();
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'b') resetPlate();
    if (k === 'h' && CALL_MODE) document.body.classList.toggle('show-ui');
    if (k === 'v') countdownRecord('vanish');
    if (k === 'a') countdownRecord('appear');
    if (k === 'c') { clearPoses(); showPoses(); setMsg('Recorded poses cleared — using built-in signs'); }
  });
  showPoses();

  let frames = 0, fpsT = performance.now();
  const loop = () => {
    const now = performance.now();
    // Only analyse new camera frames (rAF can run faster than the camera).
    if (video.currentTime !== lastVideoTime) {
      lastVideoTime = video.currentTime;
      // Hands first: the trigger never waits for segmentation.
      const t0 = performance.now();
      const res = hands.detectForVideo(video, now);
      lastHands = res.landmarks;
      if (recording) recording.push(res.landmarks);
      handleSign(res.landmarks, now);
      const want = state === 'HIDDEN' || state === 'VANISHING' ? 'appear' : 'vanish';
      const sc = poseScore(want, lastHands);
      $('match').textContent = `${want} ${isFinite(sc) ? sc.toFixed(2) : '–'}`;
      // Segmentation is the slow part: every frame only while the mask is drawn
      // or learned from; otherwise every 3rd frame (for the smoke box).
      const needMask = state === 'VANISHING' || state === 'APPEARING' ||
        (state === 'VISIBLE' && !customBg && !roomLocked);
      if (needMask || frameNo++ % 3 === 0)
        seg.segmentForVideo(video, now, (r) => updateMask(r.confidenceMasks[0]));
      $('ms').textContent = (performance.now() - t0).toFixed(0);
    }
    render(now);
    frames++;
    if (now - fpsT > 1000) { $('fps').textContent = frames; frames = 0; fpsT = now; }
    requestAnimationFrame(loop);
  };
  setMsg('');
  loop();
}

let lastHands = [];
function showPoses() {
  $('poses').textContent = `vanish: ${hasPose('vanish') ? 'recorded' : 'built-in'} · appear: ${hasPose('appear') ? 'recorded' : 'built-in'}`;
}

// 3 s countdown so you can get both hands into the pose after pressing the key.
function countdownRecord(name) {
  let n = 3;
  const tick = () => {
    if (n > 0) { setMsg(`Get into your ${name.toUpperCase()} pose… ${n}`); n--; setTimeout(tick, 1000); return; }
    // Record ~1.5 s of frames; wiggle slightly so it learns small variations.
    recording = []; setMsg(`Recording ${name}… hold it (move a little)`);
    setTimeout(() => {
      const hands = recordPose(name, recording); recording = null;
      setMsg(hands ? `${name} pose recorded (${hands} hand${hands > 1 ? 's' : ''})` : 'No hands seen — try again with better light');
      voter.reset(); lastTrigger = performance.now();
      showPoses(); setTimeout(() => setMsg(''), 1800);
    }, 1500);
  };
  tick();
}

// Background: either an image you post, or learned automatically from the camera.
let customBg = null, roomLocked = false;
function resetPlate() {
  customBg = null; roomLocked = false;
  plate.getContext('2d').clearRect(0, 0, plate.width, plate.height);
  setMsg('Using live background — it fills in automatically as you move'); setTimeout(() => setMsg(''), 2000);
}
function useImage(file) {
  if (!file || !file.type.startsWith('image/')) return;
  const img = new Image();
  img.onload = () => {
    customBg = img;
    const W = plate.width, H = plate.height, s = Math.max(W / img.width, H / img.height);
    const pc = plate.getContext('2d');
    pc.clearRect(0, 0, W, H);
    pc.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s);
    setMsg('Background image set (B = back to live background)'); setTimeout(() => setMsg(''), 2000);
  };
  img.src = URL.createObjectURL(file);
}
// One clean shot of the empty room: 5 s to step out, then a 1 s average.
function captureRoom() {
  let n = 5;
  const tick = () => {
    if (n > 0) { setMsg(`Step out of view — capturing empty room in ${n}…`); n--; setTimeout(tick, 1000); return; }
    const W = plate.width, H = plate.height;
    customBg = null;
    const pc = plate.getContext('2d');
    pc.clearRect(0, 0, W, H); pc.drawImage(video, 0, 0);
    let k = 1;
    const avg = () => { pc.globalAlpha = 1 / ++k; pc.drawImage(video, 0, 0); pc.globalAlpha = 1;
      if (k < 15) setTimeout(avg, 66); else { roomLocked = true; setMsg('Room captured ✓ — come back in'); setTimeout(() => setMsg(''), 2000); } };
    avg();
  };
  tick();
}

function setupBgImage() {
  $('roombtn').onclick = captureRoom;
  const input = $('bgfile');
  input.onchange = () => useImage(input.files[0]);
  $('bgbtn').onclick = () => input.click();
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => { e.preventDefault(); useImage(e.dataTransfer.files[0]); });
  window.addEventListener('paste', (e) => {
    const item = [...e.clipboardData.items].find((i) => i.type.startsWith('image/'));
    if (item) useImage(item.getAsFile());
  });
}

// Confidence mask → alpha canvases (person and inverse) + bounding box.
// Box dilation (separable, prefix sums): out[i]=1 if any pixel within r is > thr.
function dilate(data, w, h, thr, r) {
  const a = new Uint8Array(w * h), b = new Uint8Array(w * h), row = new Int32Array(Math.max(w, h) + 1);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) row[x + 1] = row[x] + (data[y * w + x] > thr);
    for (let x = 0; x < w; x++) a[y * w + x] = row[Math.min(w, x + r + 1)] - row[Math.max(0, x - r)] > 0;
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) row[y + 1] = row[y] + a[y * w + x];
    for (let y = 0; y < h; y++) b[y * w + x] = row[Math.min(h, y + r + 1)] - row[Math.max(0, y - r)] > 0;
  }
  return b;
}

function updateMask(mask) {
  const w = mask.width, h = mask.height, data = mask.getAsFloat32Array();
  if (maskC.width !== w) {
    maskC.width = invC.width = w; maskC.height = invC.height = h;
    maskImg = new ImageData(w, h); invImg = new ImageData(w, h);
  }
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let i = 0; i < data.length; i++) {
    const a = data[i], j = i * 4 + 3;
    maskImg.data[j] = a * 255;
    if (a > 0.5) { const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  // Background-only mask: anything even slightly person-like, grown by a safety
  // margin, is excluded, so no hair/arm/edge pixels get learned into the background.
  const grown = dilate(data, w, h, 0.05, Math.max(4, Math.round(w * 0.04)));
  for (let i = 0; i < grown.length; i++) invImg.data[i * 4 + 3] = grown[i] ? 0 : 255;
  maskC.getContext('2d').putImageData(maskImg, 0, 0);
  invC.getContext('2d').putImageData(invImg, 0, 0);
  const sx = out.width / w, sy = out.height / h;
  bbox = x1 > x0 ? { x: x0 * sx, y: y0 * sy, w: (x1 - x0) * sx, h: (y1 - y0) * sy } : null;
}

function handleSign(hands, now) {
  if (recording || state === 'VANISHING' || state === 'APPEARING') return;
  const want = state === 'VISIBLE' ? 'vanish' : 'appear';
  const hit = matches(want, hands);
  $('sign').textContent = hit ? want : '–';
  if (voter.push(hit, now) && now - lastTrigger > COOLDOWN_MS)
    start(want === 'vanish' ? 'VANISHING' : 'APPEARING', now);
}

function start(s, now) {
  voter.reset();
  if (s === 'VANISHING' && !customBg && !roomLocked) fillPlate();
  state = s; tStart = now; lastTrigger = now;
  burst(bbox ?? { x: out.width * 0.3, y: out.height * 0.2, w: out.width * 0.4, h: out.height * 0.7 });
}

const tmp = mk();
// Copy only confidently-background pixels from the live video into the plate.
// Pyramid hole fill: shrink the background step by step (holes shrink away),
// then paint each smaller level *under* the larger one. Every gap ends up
// filled with the colours around it, so nothing is black or transparent.
const filled = mk();
function fillPlate() {
  const W = plate.width, H = plate.height;
  filled.width = W; filled.height = H;
  const levels = [plate];
  let w = W, h = H;
  while (w > 2 || h > 2) {
    w = Math.max(1, w >> 1); h = Math.max(1, h >> 1);
    const c = mk(); c.width = w; c.height = h;
    c.getContext('2d').drawImage(levels[levels.length - 1], 0, 0, w, h);
    levels.push(c);
  }
  for (let i = levels.length - 2; i >= 0; i--) {
    const c = i === 0 ? filled : levels[i];
    const g = c.getContext('2d');
    if (i === 0) g.drawImage(plate, 0, 0);
    g.globalCompositeOperation = 'destination-over';
    g.drawImage(levels[i + 1], 0, 0, c.width, c.height);
    g.globalCompositeOperation = 'source-over';
  }
}
function refreshPlate() {
  if (!invImg || customBg || roomLocked) return;
  const W = out.width, H = out.height;
  if (tmp.width !== W) { tmp.width = W; tmp.height = H; }
  const t = tmp.getContext('2d');
  t.globalCompositeOperation = 'source-over';
  t.clearRect(0, 0, W, H); t.drawImage(video, 0, 0);
  t.globalCompositeOperation = 'destination-in'; t.drawImage(invC, 0, 0, W, H);
  t.globalCompositeOperation = 'source-over';
  const pc = plate.getContext('2d');
  pc.drawImage(tmp, 0, 0);
}

function render(now) {
  const W = out.width, H = out.height;
  const p = Math.min(1, (now - tStart) / TRANSITION_MS);
  if (state === 'VANISHING' && p >= 1) state = 'HIDDEN';
  if (state === 'APPEARING' && p >= 1) state = 'VISIBLE';
  $('state').textContent = state;

  if (state === 'VISIBLE') refreshPlate();

  if (state === 'VISIBLE') { ctx.drawImage(video, 0, 0); drawEffects(ctx); return; }

  let alpha = state === 'HIDDEN' ? 0 : state === 'VANISHING' ? 1 - p : p;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(customBg || roomLocked ? plate : filled, 0, 0);
  if (alpha > 0) {
    const pctx = person.getContext('2d');
    pctx.clearRect(0, 0, W, H);
    pctx.globalCompositeOperation = 'source-over';
    pctx.drawImage(video, 0, 0);
    pctx.globalCompositeOperation = 'destination-in';
    pctx.drawImage(maskC, 0, 0, W, H);
    pctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha; ctx.drawImage(person, 0, 0); ctx.globalAlpha = 1;
  }
  drawEffects(ctx);
}

init().catch((e) => {
  console.error(e);
  document.body.classList.add('show-ui'); // always show errors, even in call mode
  setMsg(e.name === 'NotAllowedError' ? 'Camera permission denied — allow it in the address bar and reload.'
    : e.name === 'NotFoundError' ? 'No camera found.'
    : e.name === 'NotReadableError' ? 'Camera is in use by another app (Zoom, Teams, OBS?). Close it and reload.'
    : 'Error: ' + e.message);
});
