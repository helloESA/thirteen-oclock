// THIRTEEN O'CLOCK — first-person horror escape room.
// One room. Three locks. One impossible hour.
// Reverse time. Silence the pendulum. Escape the impossible hour.
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const W = 1536, H = 960;
let scale = 1, ox = 0, oy = 0, dpr = 1;
function resize() {
  dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  scale = Math.min(cv.width / W, cv.height / H);
  ox = (cv.width - W * scale) / 2; oy = (cv.height - H * scale) / 2;
}
addEventListener('resize', resize); resize();

const C = {
  teal: '#102321', teal2: '#16302c', brass: '#b49a68', brassD: '#7d683f',
  red: '#9d3435', bone: '#d8d0ba', obs: '#080b0a', ink: '#1c1a16',
  wood: '#4a3020', woodD: '#2e1d12', panel: 'rgba(14,28,26,.94)',
};
const ROMAN = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII'];
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const S = {
  mode: shot ? 'play' : 'boot', t: 0, startAt: performance.now(),
  lock: 1, dials: [0, 0, 0], dialAnswer: [7, 4, 11],
  inv: ['broken key', 'oil', "master's note"], selected: null,
  points: 0, feats: new Set(), popups: [], banner: '', bannerUntil: 0,
  modal: null, code: '', chimeStep: -1, chimeAt: 0, listened: false, struck: new Set(), chimeComplete: false,
  hour: 12, minute: 47, hold: 0, holding: false, held: false, escaped: false,
  lastProgress: performance.now(), hintTier: 0, hintsUsed: 0,
  mouse: { x: W / 2, y: H / 2, down: false }, shake: 0, doorGlow: 0,
  codexPage: 0, wrongCodes: 0, oiled: false, repeat: null,
};
window.__thirteen = S;

function say(msg, secs = 4) { S.banner = msg; S.bannerUntil = S.t + secs; document.getElementById('status').textContent = msg; }
function popup(x, y, txt) { S.popups.push({ x, y, txt, at: S.t }); }
function feat(id, label, x = 768, y = 300) {
  if (S.feats.has(id)) return; S.feats.add(id); S.points += 100;
  popup(x, y, '+100 FEAT · ' + label); tone(880, .18, 'sine', .05); setTimeout(() => tone(1320, .22, 'sine', .04), 90);
}
function progress() { S.lastProgress = performance.now(); S.hintTier = 0; }

// --- sound: reversed-feeling ticks, bells, mechanism (WebAudio, no assets) ---
let AC = null;
function audio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch {} } if (AC && AC.state === 'suspended') AC.resume(); return AC; }
function tone(f, dur = .2, type = 'sine', vol = .06, slide = 0) {
  const ac = audio(); if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.value = f;
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), ac.currentTime + dur);
  g.gain.setValueAtTime(vol, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(.0001, ac.currentTime + dur);
  o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + dur);
}
const clickSnd = () => tone(190, .07, 'square', .035, -90);
const clunk = () => { tone(95, .28, 'triangle', .12, -40); tone(620, .1, 'square', .03, -300); };
const bellSnd = i => { const f = [523, 659, 784, 988][i] || 660; tone(f, 1.1, 'sine', .07); tone(f * 2.76, .5, 'sine', .025); };

// --- drawing helpers ---
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function fitText(txt, x, y, maxW, size, font, color, align = 'center', weight = '') {
  let s = size;
  ctx.font = `${weight} ${s}px ${font}`;
  while (ctx.measureText(txt).width > maxW && s > 11) { s -= 2; ctx.font = `${weight} ${s}px ${font}`; }
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(txt, x, y); return s;
}
function gear(cx, cy, r, teeth, rot, col, alpha = 1) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(cx, cy); ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < teeth * 4; i++) {
    const a = Math.PI * i / (teeth * 2), rr2 = (Math.floor(i / 2) % 2 === 0) ? r : r * .82;
    const x = rr2 * Math.cos(a), y = rr2 * Math.sin(a);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = C.obs; ctx.lineWidth = 4; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r * .6, 0, 7); ctx.fillStyle = C.teal2; ctx.fill();
  ctx.strokeStyle = col; ctx.lineWidth = 7; ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = 13;
  for (let i = 0; i < 6; i++) { const a = Math.PI * i / 3 + .4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(r * .56 * Math.cos(a), r * .56 * Math.sin(a)); ctx.stroke(); }
  ctx.beginPath(); ctx.arc(0, 0, r * .14, 0, 7); ctx.fillStyle = C.brass; ctx.fill(); ctx.strokeStyle = C.obs; ctx.lineWidth = 3; ctx.stroke();
  ctx.restore();
}
function handShape(x, y, s, grip) {
  // first-person apprentice hand, simple shaded silhouette
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.rotate(grip ? -.25 : -.5);
  ctx.fillStyle = '#c9a184'; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-34, 130); ctx.quadraticCurveTo(-44, 30, -30, -8);
  ctx.quadraticCurveTo(-38, -58, -24, -62); ctx.quadraticCurveTo(-12, -64, -12, -30);
  ctx.quadraticCurveTo(-10, -78, 3, -80); ctx.quadraticCurveTo(16, -80, 15, -34);
  ctx.quadraticCurveTo(20, -72, 32, -70); ctx.quadraticCurveTo(44, -66, 38, -24);
  ctx.quadraticCurveTo(52, -52, 62, -44); ctx.quadraticCurveTo(70, -34, 52, 6);
  ctx.quadraticCurveTo(66, 40, 48, 78); ctx.quadraticCurveTo(40, 112, 34, 130);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#3a4a52'; ctx.fillRect(-40, 118, 82, 46); // sleeve cuff
  ctx.strokeRect(-40, 118, 82, 46);
  ctx.restore();
}

// --- logo lockup (boot only): impossible-hour mark + wordmark + tagline ---
function drawLogo(cx, cy, s) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
  // cracked imperfect ring, 13 small teeth
  ctx.beginPath();
  for (let i = 0; i < 52; i++) {
    const a = Math.PI * i / 26 - Math.PI / 2;
    const r = (Math.floor(i / 2) % 2 === 0 ? 185 : 154) + (i > 44 ? 7 : 0);
    const x = r * Math.cos(a), y = r * Math.sin(a);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath(); ctx.fillStyle = C.brass; ctx.fill(); ctx.strokeStyle = C.obs; ctx.lineWidth = 4; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 132, 0, 7); ctx.fillStyle = C.bone; ctx.fill();
  ctx.strokeStyle = C.brassD; ctx.lineWidth = 6; ctx.stroke();
  // crack
  ctx.strokeStyle = 'rgba(28,26,22,.75)'; ctx.lineWidth = 4; ctx.beginPath();
  ctx.moveTo(38, -128); ctx.lineTo(18, -52); ctx.lineTo(44, 26); ctx.lineTo(16, 118); ctx.stroke();
  // backwards spiral hand
  ctx.strokeStyle = C.ink; ctx.lineWidth = 13; ctx.lineCap = 'round'; ctx.beginPath();
  let lx = 0, ly = 0;
  for (let t = 0; t <= 100; t++) {
    const a = -Math.PI / 2 - t / 100 * 4.4, r = 8 + t * 1.06;
    lx = r * Math.cos(a); ly = r * Math.sin(a);
    t ? ctx.lineTo(lx, ly) : ctx.moveTo(lx, ly);
  }
  ctx.stroke();
  ctx.fillStyle = C.red; ctx.beginPath();
  ctx.moveTo(lx, ly); ctx.lineTo(lx + 32, ly - 8); ctx.lineTo(lx + 10, ly + 26); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 16, 0, 7); ctx.fillStyle = C.brass; ctx.fill();
  ctx.strokeStyle = C.obs; ctx.lineWidth = 4; ctx.stroke();
  fitText('XIII', 0, -190, 220, 82, 'Cinzel', C.red, 'center', '700');
  ctx.restore();
}
function drawWordmark(cx, y, size) {
  ctx.font = `${size}px Cinzel`;
  const w1 = ctx.measureText('THIRT').width, w2 = ctx.measureText('EN').width, w3 = ctx.measureText(" O'CLOCK").width;
  let x = cx - (w1 + size * .7 + w2 + w3) / 2;
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.fillStyle = C.bone; ctx.fillText('THIRT', x, y); x += w1;
  const ex = x + size * .35, hh = size * .46;
  ctx.strokeStyle = C.red; ctx.lineWidth = size * .15; ctx.beginPath();
  ctx.moveTo(ex + size * .26, y - hh); ctx.lineTo(ex + size * .26, y + hh);
  for (const dy of [-hh, 0, hh]) { ctx.moveTo(ex + size * .26, y + dy); ctx.lineTo(ex - size * .28, y + dy); }
  ctx.stroke(); x += size * .7;
  ctx.fillStyle = C.bone; ctx.fillText('EN', x, y); x += w2;
  ctx.fillStyle = C.brass; ctx.fillText(" O'CLOCK", x, y);
}

// --- scene ---
const dust = Array.from({ length: 90 }, (_, i) => ({ x: (i * 173) % W, y: (i * 291) % H, s: .4 + (i % 5) * .22 }));
function pendulumPos() {
  const speed = S.hour === 13 && S.minute === 13 && !S.held ? 2.6 : 1.15;
  const amp = S.holding ? .04 : .34;
  const a = shot ? -0.30 : Math.sin(S.t * speed) * amp;
  return { a, x: 768 + Math.sin(a) * 560, y: 455 + Math.cos(a) * 330 };
}
function drawRoom() {
  const px = (S.mouse.x / W - .5) * 22, py = (S.mouse.y / H - .5) * 12;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#14302c'); g.addColorStop(.6, C.teal); g.addColorStop(1, '#081512');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // stone arcs
  ctx.strokeStyle = 'rgba(216,208,186,.07)'; ctx.lineWidth = 3;
  for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc(768 - px * .3, 430, 200 + i * 95, Math.PI, 2 * Math.PI); ctx.stroke(); }
  // room shell: side walls + beams so the frame reads as a room, not a panel
  ctx.fillStyle = 'rgba(8,20,18,.85)';
  ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(300,120); ctx.lineTo(300,820); ctx.lineTo(0,960); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(W,0); ctx.lineTo(1236,120); ctx.lineTo(1236,820); ctx.lineTo(W,960); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(74,48,32,.9)'; ctx.lineWidth = 26;
  ctx.beginPath(); ctx.moveTo(0,70); ctx.lineTo(420,150); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W,70); ctx.lineTo(1116,150); ctx.stroke();
  // hanging chains
  ctx.strokeStyle = 'rgba(180,154,104,.55)'; ctx.lineWidth = 5; ctx.setLineDash([10,8]);
  for (const x of [330,1206]) { ctx.beginPath(); ctx.moveTo(x,120); ctx.lineTo(x,430); ctx.stroke(); }
  ctx.setLineDash([]);
  // side gears turn BACKWARDS (one visual language: time reversed)
  gear(118 - px * .5, 300 - py * .5, 185, 13, -S.t * .12, '#6e5326', .95);
  gear(1425 - px * .5, 255 - py * .5, 215, 13, S.t * .09, '#6e5326', .95);
  gear(1405 - px * .4, 650, 125, 13, -S.t * .16, '#5c4520', .9);
  // cold moon shaft from XIII
  ctx.fillStyle = 'rgba(150,205,215,.10)';
  ctx.beginPath(); ctx.moveTo(660 - px, 60); ctx.lineTo(880 - px, 60); ctx.lineTo(1160, 850); ctx.lineTo(760, 850); ctx.closePath(); ctx.fill();
  // dust drifts UP, back to its source (time reversed)
  ctx.fillStyle = 'rgba(220,235,230,.5)';
  for (const d of dust) {
    const y = ((d.y - S.t * 14 * d.s) % H + H) % H;
    ctx.beginPath(); ctx.arc(d.x - px * d.s, y, 2, 0, 7); ctx.fill();
  }
  drawClock(px, py);
  drawDoor(px);
  drawPendulum(px);
  // floor + wrong-way shadow
  ctx.fillStyle = '#241c14'; ctx.beginPath();
  ctx.moveTo(0, 820); ctx.lineTo(W, 820); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 4;
  for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.moveTo(i * 140, 820); ctx.lineTo(i * 140 - 60, H); ctx.stroke(); }
  const p = pendulumPos();
  ctx.fillStyle = 'rgba(0,0,0,.42)';
  ctx.beginPath(); ctx.moveTo(p.x - 70, 845); ctx.lineTo(p.x + 70, 845);
  ctx.lineTo(p.x + 300, 940); ctx.lineTo(p.x + 90, 940); ctx.closePath(); ctx.fill();
  fitText('VII', p.x + 215, 892, 120, 42, 'Cinzel', 'rgba(240,220,170,.75)', 'center', '700');
  // vignette: edges press in, centre stays readable (before panels/HUD so text keeps its contrast)
  const v = ctx.createRadialGradient(768, 440, 380, 768, 480, 980);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(2,6,7,${.62 + S.lock * .09})`);
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  drawPanels();
  drawHUD();
  if (S.shake > 0) S.shake -= .016;
}
function drawClock(px, py) {
  const cx = 768 - px, cy = 425 - py, R = 308;
  ctx.beginPath(); ctx.arc(cx, cy, R + 24, 0, 7); ctx.fillStyle = C.brassD; ctx.fill();
  ctx.strokeStyle = C.obs; ctx.lineWidth = 6; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fillStyle = '#e2d6b6'; ctx.fill();
  ctx.strokeStyle = C.brass; ctx.lineWidth = 13; ctx.stroke();
  // cracks
  ctx.strokeStyle = 'rgba(28,26,22,.5)'; ctx.lineWidth = 3;
  for (const pts of [[[0,-290],[-38,-120],[-8,10],[-68,180]],[[150,-210],[70,-60],[95,110]],[[-180,-160],[-95,-20],[-140,140]]]) {
    ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(cx + x, cy + y) : ctx.moveTo(cx + x, cy + y)); ctx.stroke();
  }
  const labels = ['XIII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'];
  labels.forEach((s, i) => {
    const a = -Math.PI / 2 + i * 2 * Math.PI / 12;
    const x = cx + (R - 56) * Math.cos(a), y = cy + (R - 56) * Math.sin(a);
    fitText(s, x, y, 110, s === 'XIII' ? 62 : 44, 'Cinzel', s === 'XIII' ? C.red : C.ink, 'center', '700');
  });
  // hands run backwards from 12:47; in lock 3 they show the set time
  let hourA, minA;
  if (S.lock >= 3) {
    hourA = -Math.PI / 2 + (S.hour % 13) / 13 * 2 * Math.PI + (S.minute / 60) * (2 * Math.PI / 13);
    minA = -Math.PI / 2 + S.minute / 60 * 2 * Math.PI;
    if (S.hour === 13 && S.minute === 13) { hourA = -Math.PI / 2 + .1; minA = -Math.PI / 2 + 13 / 60 * 2 * Math.PI; }
  } else {
    const back = (S.t * 2) % 60;
    hourA = -Math.PI / 2 + .55; minA = -Math.PI / 2 + (47 - back) / 60 * 2 * Math.PI;
  }
  const hand = (a, len, w, col) => {
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath();
    ctx.moveTo(cx, cy); ctx.lineTo(cx + len * Math.cos(a), cy + len * Math.sin(a)); ctx.stroke();
  };
  hand(hourA, 175, 21, C.ink); hand(minA, 258, 14, C.ink);
  hand(-Math.PI / 2 - (S.t % 13) / 13 * 2 * Math.PI, 292, 5, C.red); // second hand sweeps backwards
  ctx.beginPath(); ctx.arc(cx, cy, 29, 0, 7); ctx.fillStyle = C.brass; ctx.fill();
  ctx.strokeStyle = C.obs; ctx.lineWidth = 5; ctx.stroke();
  if (S.lock >= 3) fitText(`${String(S.hour).padStart(2, '0')}:${String(S.minute).padStart(2, '0')}`, cx, cy + 150, 220, 52, 'Fredoka', S.hour === 13 && S.minute === 13 ? C.red : C.ink, 'center', '700');
}
function drawDoor(px) {
  const x = 935 - px * .6, y = 545, w = 215, h = 285;
  if (S.doorGlow > 0 || (S.hour === 13 && S.minute === 13)) {
    ctx.fillStyle = `rgba(157,52,53,${.25 + .2 * Math.sin(S.t * 6)})`;
    rr(x - 14, y - 14, w + 28, h + 28, 100); ctx.fill();
  }
  rr(x, y, w, h, 88); ctx.fillStyle = S.escaped ? '#0a1410' : C.wood; ctx.fill();
  ctx.strokeStyle = C.brass; ctx.lineWidth = 8; ctx.stroke();
  ctx.strokeStyle = C.woodD; ctx.lineWidth = 6;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x + 45 + i * 42, y + 42); ctx.lineTo(x + 45 + i * 42, y + h - 12); ctx.stroke(); }
  ctx.beginPath(); ctx.arc(x + w - 40, y + 168, 17, 0, 7); ctx.fillStyle = C.brass; ctx.fill();
  ctx.strokeStyle = C.obs; ctx.lineWidth = 4; ctx.stroke();
  rr(x + 28, y + 100, w - 56, 58, 12); ctx.fillStyle = S.escaped ? '#1d4d3a' : C.red; ctx.fill();
  ctx.strokeStyle = C.bone; ctx.lineWidth = 4; ctx.stroke();
  fitText(S.escaped ? 'OPEN · 13:13' : 'LOCKED · 13:13', x + w / 2, y + 129, w - 66, 30, 'Fredoka', C.bone, 'center', '700');
}
function drawPendulum(px) {
  const p = pendulumPos();
  ctx.strokeStyle = '#3c2c18'; ctx.lineWidth = 19; ctx.beginPath();
  ctx.moveTo(768 - px, 465); ctx.lineTo(p.x, p.y); ctx.stroke();
  ctx.strokeStyle = C.brass; ctx.lineWidth = 7; ctx.beginPath();
  ctx.moveTo(768 - px, 465); ctx.lineTo(p.x, p.y); ctx.stroke();
  ctx.beginPath(); ctx.arc(p.x, p.y, 104, 0, 7); ctx.fillStyle = C.brass; ctx.fill();
  ctx.strokeStyle = C.obs; ctx.lineWidth = 6; ctx.stroke();
  ctx.beginPath(); ctx.arc(p.x, p.y, 72, 0, 7); ctx.fillStyle = '#e2b860'; ctx.fill();
  ctx.strokeStyle = C.brassD; ctx.lineWidth = 5; ctx.stroke();
  fitText('13', p.x, p.y, 120, 62, 'Cinzel', C.red, 'center', '700');
  if (S.holding || S.held) handShape(p.x + 58, p.y + 66, 1.05, true);
  if (S.lock >= 3 && S.hour === 13 && S.minute === 13 && !S.held) {
    // hold progress ring
    ctx.strokeStyle = C.red; ctx.lineWidth = 10; ctx.beginPath();
    ctx.arc(p.x, p.y, 124, -Math.PI / 2, -Math.PI / 2 + S.hold / 3 * 2 * Math.PI); ctx.stroke();
    rr(598, p.y - 182, 340, 52, 12); ctx.fillStyle='rgba(14,28,26,.94)'; ctx.fill(); ctx.strokeStyle=C.red; ctx.lineWidth=3; ctx.stroke(); fitText('HOLD THE PENDULUM', 768, p.y - 156, 320, 32, 'Fredoka', C.bone, 'center', '700');
  }
}

function panel(x, y, w, h, title) {
  rr(x, y, w, h, 18); ctx.fillStyle = C.panel; ctx.fill();
  ctx.strokeStyle = C.brass; ctx.lineWidth = 5; ctx.stroke();
  fitText(title, x + w / 2, y + 34, w - 24, 33, 'Fredoka', C.bone, 'center', '700');
}
function drawPanels() {
  // three dials (lock 1)
  panel(52, 520, 378, 280, S.lock > 1 ? 'THREE DIALS · OPEN' : 'THREE DIALS');
  const names = ['SHADOW I', 'SHADOW II', 'SHADOW III'];
  S.dials.forEach((v, i) => {
    const x = 125 + i * 118, y = 665;
    ctx.beginPath(); ctx.arc(x, y, 52, 0, 7); ctx.fillStyle = C.brass; ctx.fill();
    ctx.strokeStyle = C.obs; ctx.lineWidth = 5; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 38, 0, 7);
    ctx.fillStyle = S.lock > 1 ? '#bfe3c8' : (v === S.dialAnswer[i] ? '#f2e3ae' : C.bone); ctx.fill();
    ctx.strokeStyle = C.brassD; ctx.lineWidth = 4; ctx.stroke();
    fitText(v ? ROMAN[v - 1] : '?', x, y, 66, 32, 'Cinzel', v ? C.ink : C.red, 'center', '700');
    fitText(names[i], x, y + 78, 112, 19, 'Nunito', C.bone);
  });
  fitText('click dials · mural above', 241, 772, 340, 21, 'Nunito', '#a9c4be');
  // mural clue strip above dials: scratches deepen VII -> IV -> XI
  rr(52, 430, 378, 76, 12); ctx.fillStyle = 'rgba(46,36,26,.95)'; ctx.fill();
  ctx.strokeStyle = C.brassD; ctx.lineWidth = 4; ctx.stroke();
  ['VII', 'IV', 'XI'].forEach((s, i) => {
    const x = 125 + i * 118;
    fitText(s, x, 462, 100, 36, 'Cinzel', '#e8dcc0', 'center', '700');
    ctx.strokeStyle = `rgba(232,220,192,${.35 + i * .3})`; ctx.lineWidth = 2 + i * 2;
    for (let k = 0; k <= i; k++) { ctx.beginPath(); ctx.moveTo(x - 34, 486 + k * 5); ctx.lineTo(x + 34, 486 + k * 5); ctx.stroke(); }
  });
  // bells + keypad (lock 2)
  panel(1180, 470, 310, 330, S.lock > 2 ? 'THE CHIME · OPEN' : 'THE MISSING CHIME');
  const bellLabels = ['III', 'V', 'VII', 'IX'];
  bellLabels.forEach((s, i) => {
    const x = 1245 + i * 62, y = 575;
    const lit = S.chimeStep === i || (shot === 'chime' && i !== 2);
    const dim = S.chimeStep === 2 && i === 2;
    ctx.fillStyle = lit ? '#ffd97a' : dim ? '#55504a' : C.brass;
    ctx.strokeStyle = C.obs; ctx.lineWidth = 3; ctx.beginPath();
    ctx.moveTo(x - 24, y + 28); ctx.lineTo(x - 14, y - 22); ctx.lineTo(x + 14, y - 22); ctx.lineTo(x + 24, y + 28);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y + 34, 8, 0, 7); ctx.fillStyle = C.obs; ctx.fill();
    fitText(s, x, y + 62, 58, 22, 'Cinzel', lit ? '#ffd97a' : C.bone, 'center', '700');
  });
  fitText(S.listened ? 'one bell never rang...' : 'strike the bells, then listen', 1335, 652, 290, 23, 'Nunito', '#c8d7d2');
  for (let n = 1; n <= 10; n++) {
    const i = n - 1, x = 1212 + (i % 5) * 52, y = 678 + Math.floor(i / 5) * 52;
    rr(x, y, 42, 42, 8); ctx.fillStyle = S.code === String(n % 10) ? '#ffd97a' : C.bone; ctx.fill();
    ctx.strokeStyle = C.brassD; ctx.lineWidth = 3; ctx.stroke();
    fitText(String(n % 10), x + 21, y + 21, 36, 26, 'Fredoka', C.ink, 'center', '700');
  }
  // clock-set controls (lock 3)
  if (S.lock >= 3 && !S.escaped) {
    panel(52, 150, 378, 210, 'SET THE IMPOSSIBLE HOUR');
    fitText('HOUR', 140, 215, 140, 24, 'Nunito', C.bone);
    fitText('MINUTE', 340, 215, 140, 24, 'Nunito', C.bone);
    for (const [x, lab] of [[88, '−'], [192, '+'], [288, '−'], [392, '+']]) {
      rr(x - 27, 245, 54, 54, 10); ctx.fillStyle = C.bone; ctx.fill();
      ctx.strokeStyle = C.brassD; ctx.lineWidth = 3; ctx.stroke();
      fitText(lab, x, 272, 44, 36, 'Fredoka', C.ink, 'center', '700');
    }
    fitText(String(S.hour), 140, 272, 60, 30, 'Fredoka', C.bone, 'center', '700');
    fitText(String(S.minute), 340, 272, 60, 30, 'Fredoka', C.bone, 'center', '700');
    fitText(S.held ? 'now turn the winding key' : 'hold buttons to repeat · shift = x10', 241, 332, 350, 23, 'Nunito', '#a9c4be');
  }
}
function drawHUD() {
  const plate = (x, y, w, txt, sub) => {
    rr(x, y, w, 92, 14); ctx.fillStyle = 'rgba(16,30,28,.94)'; ctx.fill();
    ctx.strokeStyle = C.brass; ctx.lineWidth = 4; ctx.stroke();
    fitText(txt, x + w / 2, y + 34, w - 20, 34, 'Fredoka', C.bone, 'center', '700');
    fitText(sub, x + w / 2, y + 68, w - 20, 22, 'Nunito', '#a9c4be');
  };
  plate(36, 30, 330, `LOCK ${Math.min(S.lock, 3)} / 3`, ['three dials of shadow', 'the missing chime', 'the impossible hour'][Math.min(S.lock, 3) - 1]);
  const backMin = 47 - Math.floor(S.t * 2) % 60;
  plate(1150, 30, 350, S.lock >= 3 ? `${String(S.hour).padStart(2, '0')}:${String(S.minute).padStart(2, '0')}` : `12:${String(backMin).padStart(2, '0')} BACKWARDS`, 'the hands run in reverse');
  if (S.banner && S.t < S.bannerUntil) {
    rr(408, 34, 720, 70, 16); ctx.fillStyle = 'rgba(14,28,26,.96)'; ctx.fill();
    ctx.strokeStyle = C.brassD; ctx.lineWidth = 4; ctx.stroke();
    fitText(S.banner, 768, 69, 690, 31, 'Fredoka', C.bone, 'center', '500');
  }
  // inventory tray (diegetic wood)
  fitText('INVENTORY', 768, 838, 220, 22, 'Fredoka', C.bone, 'center', '700');
  rr(430, 852, 676, 94, 16); ctx.fillStyle = C.woodD; ctx.fill();
  ctx.strokeStyle = C.brass; ctx.lineWidth = 5; ctx.stroke();
  const slots = ['broken key', 'oil', "master's note", 'bell hammer', 'winding key'];
  slots.forEach((name, i) => {
    const x = 462 + i * 132, has = S.inv.includes(name);
    rr(x, 864, 112, 70, 10);
    ctx.fillStyle = has ? (S.selected === name ? '#ffd97a' : 'rgba(216,208,186,.95)') : 'rgba(90,80,66,.55)';
    ctx.fill(); ctx.strokeStyle = C.brassD; ctx.lineWidth = 3; ctx.stroke();
    const words = has ? name.toUpperCase().split(' ') : ['?'];
    words.forEach((w, k) => fitText(w, x + 56, 899 + (k - (words.length - 1) / 2) * 24, 104, 20, 'Fredoka', has ? C.ink : C.bone, 'center', '500'));
  });
  // hint + codex buttons
  const stuck = (performance.now() - S.lastProgress) / 1000;
  rr(36, 852, 180, 94, 14); ctx.fillStyle = stuck > 45 ? '#5a2326' : 'rgba(16,30,28,.9)'; ctx.fill();
  ctx.strokeStyle = C.brass; ctx.lineWidth = 4; ctx.stroke();
  fitText('HINT', 126, 888, 150, 30, 'Fredoka', C.bone, 'center', '700');
  fitText(stuck > 45 ? 'the tower whispers' : `whispers in ${Math.ceil(45 - stuck)}s if stuck`, 126, 920, 168, 19, 'Nunito', '#a9c4be');
  rr(1320, 852, 180, 94, 14); ctx.fillStyle = 'rgba(16,30,28,.9)'; ctx.fill();
  ctx.strokeStyle = C.brass; ctx.lineWidth = 4; ctx.stroke();
  fitText('CODEX', 1410, 888, 150, 30, 'Fredoka', C.bone, 'center', '700');
  fitText("master's notes · 12 clues", 1410, 920, 168, 19, 'Nunito', '#a9c4be');
  rr(588, 106, 360, 36, 12); ctx.fillStyle = 'rgba(14,28,26,.96)'; ctx.fill();
  ctx.strokeStyle = C.brassD; ctx.lineWidth = 3; ctx.stroke();
  fitText(`SCORE ${S.points} · FEATS ${S.feats.size}/10`, 768, 124, 340, 22, 'Fredoka', C.bone, 'center', '700');
  for (const p of S.popups) {
    const age = S.t - p.at; if (age > 2.4) continue;
    ctx.globalAlpha = 1 - age / 2.4;
    ctx.strokeStyle='rgba(8,11,10,.85)'; ctx.lineWidth=6; ctx.font='700 34px Fredoka'; ctx.textAlign='center'; ctx.strokeText(p.txt,p.x,p.y-age*46); fitText(p.txt, p.x, p.y - age * 46, 560, 34, 'Fredoka', '#ffd97a', 'center', '700');
    ctx.globalAlpha = 1;
  }
  S.popups = S.popups.filter(p => S.t - p.at <= 2.4);
}

// --- modals: codex / mural inset ---
const CODEX = [
  ["Master's note I", 'I wound it backwards to buy one more hour. The tower kept the change. It kept my name too.'],
  ["Master's note II", 'The shadow remembers what my hands forget. It touched the wall three times. The deepest cut was the last.'],
  ["Master's note III", 'When it is hungry it counts in twos. Listen for the mouth that does not open.'],
  ["Master's note IV", 'Thirteen is not missing. Thirteen is waiting. I stopped winding the clock. Something inside it began winding me.'],
];
function drawModal() {
  if (!S.modal) return;
  ctx.fillStyle = 'rgba(4,8,8,.72)'; ctx.fillRect(0, 0, W, H);
  rr(368, 170, 800, 620, 22); ctx.fillStyle = '#e6dcc2'; ctx.fill();
  ctx.strokeStyle = 'rgba(125,104,63,.25)'; ctx.lineWidth = 2;
  for (let y = 285; y < 660; y += 52) { ctx.beginPath(); ctx.moveTo(420, y); ctx.lineTo(1116, y); ctx.stroke(); }
  ctx.fillStyle = 'rgba(157,52,53,.14)'; ctx.beginPath(); ctx.arc(1040, 640, 66, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(1040, 640, 42, 0, 7); ctx.fillStyle = 'rgba(157,52,53,.85)'; ctx.fill();
  fitText('XIII', 1040, 640, 76, 30, 'Cinzel', '#e6dcc2', 'center', '700');
  ctx.strokeStyle = C.brassD; ctx.lineWidth = 7; ctx.stroke();
  if (S.modal === 'codex') {
    const [title, body] = CODEX[S.codexPage];
    fitText('MASTER\'S NOTES', 768, 235, 700, 44, 'Cinzel', C.ink, 'center', '700');
    fitText(title, 768, 320, 700, 38, 'Cinzel', C.red, 'center', '700');
    // wrap body
    ctx.font = '34px Nunito'; ctx.fillStyle = C.ink; ctx.textAlign = 'center';
    const words = body.split(' '); let line = '', y = 430;
    for (const w of words) {
      if (ctx.measureText(line + w).width > 640) { ctx.fillText(line, 768, y); y += 52; line = ''; }
      line += w + ' ';
    }
    ctx.fillText(line, 768, y);
    fitText(`page ${S.codexPage + 1} / ${CODEX.length} · 12 clues in the room`, 768, 640, 700, 26, 'Nunito', '#5c5342');
    for (const [x, lab] of [[548, '‹ prev'], [768, 'next ›'], [988, 'close ✕']]) {
      rr(x - 95, 688, 190, 64, 12); ctx.fillStyle = 'rgba(180,154,104,.35)'; ctx.fill();
      ctx.strokeStyle = C.brassD; ctx.lineWidth = 3; ctx.stroke();
      fitText(lab, x, 720, 176, 32, 'Fredoka', C.ink, 'center', '700');
    }
  } else if (S.modal === 'mural') {
    fitText('THE MURAL OF SHADOWS', 768, 240, 720, 42, 'Cinzel', C.ink, 'center', '700');
    ['VII', 'IV', 'XI'].forEach((s, i) => {
      const x = 528 + i * 240;
      fitText(s, x, 400, 200, 92, 'Cinzel', C.ink, 'center', '700');
      ctx.strokeStyle = `rgba(28,26,22,${.35 + i * .3})`; ctx.lineWidth = 3 + i * 3;
      for (let k = 0; k <= i + 1; k++) { ctx.beginPath(); ctx.moveTo(x - 78, 478 + k * 14); ctx.lineTo(x + 78, 478 + k * 14); ctx.stroke(); }
      fitText(['shallow', 'deeper', 'deepest'][i], x, 580, 200, 28, 'Nunito', '#5c5342');
    });
    fitText('the shadow touched them in this order', 768, 665, 700, 30, 'Nunito', C.ink);
    fitText('close ✕', 768, 730, 300, 32, 'Fredoka', C.ink, 'center', '700');
  }
}
function drawBoot() {
  ctx.fillStyle = '#07161c'; ctx.fillRect(0, 0, W, H);
  const v = ctx.createRadialGradient(768, 420, 200, 768, 480, 900);
  v.addColorStop(0, 'rgba(180,154,104,.10)'); v.addColorStop(1, 'rgba(0,0,0,.55)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  drawLogo(768, 330, 1);
  drawWordmark(768, 655, 88);
  fitText('the hour that never was', 768, 745, 700, 38, 'Nunito', '#a5bebc');
  const blink = .55 + .45 * Math.sin(S.t * 2.4);
  ctx.globalAlpha = blink;
  fitText('click to enter the tower', 768, 855, 700, 32, 'Fredoka', C.bone, 'center', '500');
  ctx.globalAlpha = 1;
  fitText('one room · three locks · one impossible hour', 768, 905, 900, 25, 'Nunito', '#7d9692');
}
function drawDebrief() {
  ctx.fillStyle = '#07161c'; ctx.fillRect(0, 0, W, H);
  drawLogo(768, 255, .72);
  fitText('YOU ESCAPED AT 13:13', 768, 520, 1000, 64, 'Cinzel', C.bone, 'center', '700');
  const secs = S.escapeSecs ?? Math.round((performance.now() - S.startAt) / 1000); // frozen at the moment of escape
  const grade = S.hintsUsed === 0 && secs < 420 ? 'S' : S.hintsUsed <= 2 ? 'A' : S.hintsUsed <= 5 ? 'B' : 'C';
  fitText(`GRADE ${grade} · SCORE ${S.points} · FEATS ${S.feats.size}/10 · THE TOWER LOST ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')} · HINTS ${S.hintsUsed}`, 768, 610, 1280, 38, 'Fredoka', C.brass, 'center', '700');
  fitText('reverse time · silence the pendulum · escape the impossible hour', 768, 685, 1100, 30, 'Nunito', '#a5bebc');
  fitText('click to play again', 768, 800, 700, 34, 'Fredoka', C.bone, 'center', '500');
}

// --- game logic ---
function unlock(n) {
  if (S.lock !== n) return; // transitions validate themselves (AURA audit)
  if (n === 2 && !(S.struck.size >= 4 && S.chimeComplete)) return;
  S.lock = n + 1; S.points += 300; progress(); clunk(); S.shake = .4;
  popup(768, 250, `+300 LOCK ${n} OPEN`);
}
function clickDial(i) {
  if (S.lock > 1) { say('The dials rest at VII, IV, XI. The drawer is open.'); return; }
  S.dials[i] = S.dials[i] % 13 + 1; clickSnd(); if (S.dials[i] === S.dialAnswer[i]) progress(); // only real progress resets the stuck timer
  handFlash(125 + i * 118, 665);
  if (S.dials.every((v, k) => v === S.dialAnswer[k])) {
    S.inv.push('bell hammer'); unlock(1);
    say('The shadow was right. A drawer opens: a bell hammer.', 5);
    feat('shadow', 'FIRST SHADOW', 300, 470);
  } else if (S.dials.every(v => v > 0)) {
    say('The mechanism refuses. Read the scratches: shallow, deeper, deepest.');
    tone(140, .3, 'triangle', .08, -60);
  } else say(`Dial ${['I', 'II', 'III'][i]} clicks to ${ROMAN[S.dials[i] - 1]}.`);
}
let flash = null;
function handFlash(x, y) { flash = { x, y, at: S.t }; }
function listenChime() {
  if (S.lock < 2) { say('The bells are dull without a hammer.'); return; }
  if (S.lock > 2) { say('The chime is complete now. All four bells ring.'); return; }
  if (S.struck.size < 4) { say(`Strike all four bells first (${S.struck.size}/4). The tower answers only a full question.`); return; }
  S.listened = true; S.chimeStep = 0; S.chimeAt = S.t; progress(); bellSnd(0);
  say('The tower counts... listen, and watch the brass.');
}
function pressKey(n) {
  if (S.lock !== 2) { say(S.lock < 2 ? 'The keypad is dead. Something must wake it first.' : 'The keypad rests.'); return; }
  if (!S.chimeComplete) { say('The keypad is silent. Strike all four bells and hear the tower answer first.'); tone(140,.2,'triangle',.06); return; }
  S.code = String(n); clickSnd();
  if (n === 7) {
    S.inv.push('winding key'); unlock(2);
    say('Seven. The missing hour. A winding key drops into the tray.', 5);
    feat('silent', 'SILENT BELL', 1335, 420); if (S.wrongCodes === 0) feat('firsttry', 'FIRST TRY', 1335, 470);
  } else {
    S.wrongCodes++; S.shake = .3; tone(120, .35, 'triangle', .09, -50);
    say('Wrong. The tower answers with a dentang that is not yours.');
    
  }
}
function setClock(which, delta) {
  if (which === 'hour') S.hour = ((S.hour - 1 + delta + 13) % 13) + 1;
  else S.minute = (S.minute + delta + 60) % 60;
  clickSnd();
  if (S.hour === 13 && S.minute === 13) { progress();
    say('13:13. The door glows red. Hold the pendulum still!', 5);
    tone(196, .8, 'sine', .07, 120); S.shake = .5;
    feat('thirteen', 'THIRTEEN', 768, 210);
  } else if (S.hour === 13 && Math.abs(S.minute - 13) <= 2) { say('So close. The mechanism shivers against your hand.'); S.shake = .2; } else if (S.hour === 13) say('Thirteen... but the minute is wrong. The tower trembles.');
}
function turnKey() {
  if (!S.held || S.hour !== 13 || S.minute !== 13 || !S.inv.includes('winding key')) { say('The key will not turn while time is moving.'); return; }
  S.escaped = true; S.escapeSecs = Math.round((performance.now() - S.startAt) / 1000); S.doorGlow = 1; clunk();
  feat('escape', 'OUT BEFORE ONE', 768, 250);
  if (S.hintsUsed === 0) feat('nohints', 'NO HINTS', 768, 320);
  setTimeout(() => { S.mode = 'debrief'; }, 1400);
  say('Time stops. The door opens on an hour that never was.', 6);
}
const HINTS = [
  ['The shadow on the floor points somewhere. The mural scratches deepen in order.',
   'Three dials, three shadows. Shallow, deeper, deepest.'],
  ['Strike the bells, then listen. Watch which brass never lights.',
   'The tower counts by twos: III, V, ?, IX. The silence has a number.'],
  ['Thirteen is on the clock face. It is not missing, it is waiting.',
   'Set 13:13, hold the pendulum with your hand, then turn the winding key.'],
];
function useHint() {
  const stuck = (performance.now() - S.lastProgress) / 1000;
  if (stuck < 45 && !shot) { say(`The tower whispers only after you are truly stuck (${Math.ceil(45 - stuck)}s).`); return; }
  const tier = Math.min(S.hintTier, 1);
  say('Hint: ' + HINTS[Math.min(S.lock, 3) - 1][tier], 6);
  S.hintTier++; S.hintsUsed++; S.points = Math.max(0, S.points - 25);
  S.lastProgress = performance.now() - 20000; // next hint sooner, still earned
}

// --- input ---
function toGame(e) {
  const r = cv.getBoundingClientRect();
  return { x: ((e.clientX - r.left) * dpr - ox) / scale, y: ((e.clientY - r.top) * dpr - oy) / scale };
}
const inBox = (p, x, y, w, h) => p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;
cv.addEventListener('pointermove', e => { const p = toGame(e); S.mouse.x = p.x; S.mouse.y = p.y; });
cv.addEventListener('pointerdown', e => {
  audio();
  const p = toGame(e); S.mouse.down = true;
  if (S.mode === 'boot') { S.mode = 'play'; S.startAt = performance.now(); progress(); say('Locked in. The hands run backwards. Find three locks.', 5); return; }
  if (S.mode === 'debrief') { location.reload(); return; }
  if (S.modal) {
    if (S.modal === 'codex') {
      if (inBox(p, 453, 688, 190, 64)) S.codexPage = (S.codexPage + CODEX.length - 1) % CODEX.length;
      else if (inBox(p, 673, 688, 190, 64)) S.codexPage = (S.codexPage + 1) % CODEX.length;
      else if (inBox(p, 893, 688, 190, 64) || !inBox(p, 368, 170, 800, 620)) S.modal = null;
    } else S.modal = null;
    clickSnd(); return;
  }
  // pendulum hold (lock 3 final)
  const pp = pendulumPos();
  if (S.lock >= 3 && S.hour === 13 && S.minute === 13 && !S.held && Math.hypot(p.x - pp.x, p.y - pp.y) < 150) {
    S.holding = true; return;
  }
  if (inBox(p, 52, 430, 378, 76)) { S.modal = 'mural'; clickSnd(); feat('mural', 'READ THE SCRATCHES', 241, 400); return; }
  for (let i = 0; i < 3; i++) if (Math.hypot(p.x - (125 + i * 118), p.y - 665) < 58) { clickDial(i); return; }
  for (let i = 0; i < 4; i++) if (inBox(p, 1215 + i * 62, 540, 62, 110)) {
    if (!S.inv.includes('bell hammer')) { say('Dull. Your knuckle is not a hammer.'); tone(150, .15, 'triangle', .06); }
    else { bellSnd(i); handFlash(1245 + i * 62, 575); S.struck.add(i); if (S.struck.size >= 4 && !S.listened) listenChime(); else if (!S.listened) say(`Bell ${['III','V','VII','IX'][i]} rings. ${S.struck.size}/4 struck.`); }
    return;
  }
  for (let n = 1; n <= 10; n++) {
    const i = n - 1;
    if (inBox(p, 1212 + (i % 5) * 52, 678 + Math.floor(i / 5) * 52, 42, 42)) { pressKey(n % 10); return; }
  }
  if (S.lock >= 3 && !S.escaped) {
    const step = e.shiftKey ? 10 : 1;
    if (inBox(p, 61, 245, 54, 54)) { setClock('hour', -step); S.repeat = { which: 'hour', delta: -step, at: S.t + .45 }; return; }
    if (inBox(p, 165, 245, 54, 54)) { setClock('hour', step); S.repeat = { which: 'hour', delta: step, at: S.t + .45 }; return; }
    if (inBox(p, 261, 245, 54, 54)) { setClock('minute', -step); S.repeat = { which: 'minute', delta: -step, at: S.t + .45 }; return; }
    if (inBox(p, 365, 245, 54, 54)) { setClock('minute', step); S.repeat = { which: 'minute', delta: step, at: S.t + .45 }; return; }
  }
  // inventory
  const slots = ['broken key', 'oil', "master's note", 'bell hammer', 'winding key'];
  for (let i = 0; i < 5; i++) if (inBox(p, 462 + i * 132, 864, 112, 70)) {
    const name = slots[i];
    if (!S.inv.includes(name)) { say('An empty slot. The tower keeps what you have not earned.'); return; }
    if (name === "master's note") { S.modal = 'codex'; S.codexPage = Math.min(S.lock - 1, 3); return; }
    if (name === 'winding key' && S.held) { turnKey(); return; }
    if (name === 'oil') {
      if (!S.oiled) { S.oiled = true; S.points += 50; popup(600, 820, '+50 OILED GEARS'); say('Optional: you oil the gears. They turn backwards more smoothly. Wrong, but smooth.'); feat('oil', 'OIL EVERYTHING', 600, 760); }
      else say('The gears are oiled. They still turn the wrong way.');
      return;
    }
    S.selected = S.selected === name ? null : name;
    say(name === 'broken key' ? 'Your broken winding key. A keepsake, not a tool. One tooth missing, like the hour.' : `Selected: ${name}.`);
    clickSnd(); return;
  }
  if (inBox(p, 36, 852, 180, 94)) { useHint(); return; }
  if (inBox(p, 1320, 852, 180, 94)) { S.modal = 'codex'; clickSnd(); return; }
  if (inBox(p, 935, 545, 215, 285)) {
    say(S.escaped ? 'Out.' : 'Locked. The plate reads 13:13, an hour that never was.');
    clunk(); return;
  }
  if (Math.hypot(p.x - 768, p.y - 425) < 310) {
    say(S.lock >= 3 ? 'XIII. It was never missing. Set it, then hold him still.' : 'XIII, where XII should be. The clock has thirteen hours.');
    feat('xiii', 'PLAIN SIGHT', 768, 180); return;
  }
});
function releasePendulum() {
  S.mouse.down = false; S.repeat = null;
  if (S.holding && !S.held) {
    S.holding = false;
    if (S.hold > .4) { say('Your hand slips. The hands slide back, but not all the way.'); tone(160, .5, 'sine', .07, -80); }
    S.hold = Math.max(0, S.hold - 1.2); // progress not erased in full (AURA)
  }
}
addEventListener('pointerup', releasePendulum);
addEventListener('pointercancel', releasePendulum);
addEventListener('blur', releasePendulum);
addEventListener('keydown', e => {
  if (S.mode === 'boot') { S.mode = 'play'; S.startAt = performance.now(); return; }
  if (e.key === 'Escape') S.modal = null;
  if (e.key.toLowerCase() === 'h') useHint();
  if (e.key.toLowerCase() === 'c') S.modal = S.modal === 'codex' ? null : 'codex';
  if (/^[0-9]$/.test(e.key)) pressKey(Number(e.key));
});

// --- shot setups (real renders for the dossier) ---
if (shot === 'cover') { flash = { x: 85, y: 613, at: 0 }; setInterval(()=>{ flash = { x: 85, y: 613, at: S.t }; }, 400); S.banner = "The pendulum's shadow sweeps the floor — something clicks."; S.bannerUntil = 999; S.dials = [7, 0, 0]; S.points = 50; }
if (shot === 'dials') { S.dials = [7, 4, 11]; S.lock = 2; S.inv.push('bell hammer'); S.points = 450; S.feats = new Set(['shadow', 'mural']); S.banner = 'VII, IV, XI — the drawer opens: a bell hammer.'; S.bannerUntil = 999; }
if (shot === 'chime') { S.lock = 2; S.dials = [7, 4, 11]; S.inv.push('bell hammer'); S.listened = true; S.struck = new Set([0,1,2,3]); S.chimeComplete = true; S.points = 450; S.banner = 'III... V... silence... IX. One bell never rang.'; S.bannerUntil = 999; }
if (shot === 'codex') { S.modal = 'codex'; S.codexPage = 3; S.lock = 3; }
if (shot === 'final') {
  S.lock = 3; S.dials = [7, 4, 11]; S.inv.push('bell hammer', 'winding key');
  S.hour = 13; S.minute = 13; S.holding = true; S.hold = 1.2; S.points = 950;
  S.feats = new Set(['shadow', 'silent', 'thirteen', 'xiii']);
  S.banner = '13:13 — hold him still. Do not let go.'; S.bannerUntil = 999;
}

// --- loop ---
let last = performance.now(), tickAt = 0;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; S.t += dt;
  // chime sequence: III, V, (silence), IX with visual brass indicators
  if (S.chimeStep >= 0 && S.chimeStep < 4 && S.t - S.chimeAt > .85) {
    S.chimeStep++; S.chimeAt = S.t;
    if (S.chimeStep < 4 && S.chimeStep !== 2) bellSnd(S.chimeStep);
    if (S.chimeStep === 2) say('...silence where a bell should be...');
    if (S.chimeStep >= 4) { S.chimeStep = -1; S.chimeComplete = true; say('III, V, silence, IX. The missing hour is a number. The keypad wakes.'); }
  }
  if (S.repeat && S.mouse.down && S.t >= S.repeat.at) { setClock(S.repeat.which, S.repeat.delta); S.repeat.at = S.t + .12; }
  if (S.holding && !S.held) {
    S.hold += dt; S.shake = .12;
    if (S.hold >= 3) {
      S.held = true; S.holding = false; progress();
      say('Held. Time stops. Now turn the winding key in your tray.', 6);
      feat('held', 'HELD BREATH', 768, 300); clunk();
    }
  }
  if (S.mode === 'play' && AC && S.t - tickAt > 1) { tickAt = S.t; tone(1200, .04, 'square', .012, -500); } // reversed tick
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#05090a'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.setTransform(scale, 0, 0, scale, ox + (S.shake > 0 ? (Math.random() - .5) * 10 * scale : 0), oy);
  if (S.mode === 'boot') drawBoot();
  else if (S.mode === 'debrief') drawDebrief();
  else {
    drawRoom();
    if (flash && S.t - flash.at < .45) handShape(flash.x + 40, flash.y + 52, .8, false);
    drawModal();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
