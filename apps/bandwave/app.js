/* Bandwave's main screen, EQ library and EQ editor, rebuilt for the browser from the app's C++ (ui/main.cpp,
   reactive.hpp, model.hpp). The formulas and numbers are the app's own. The earbuds are simulated. */

const $ = (id) => document.getElementById(id);
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const ease = (t) => t * t * (3 - 2 * t);
const still = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- The EQs: five bands, then Clear Bass ---------- */

const BAND_NAMES = ['400 Hz', '1 kHz', '2.5 kHz', '6.3 kHz', '16 kHz'];
const BANK = 6; // the first six are on the main screen
const eqs = [
  { name: 'Off', curve: [0, 0, 0, 0, 0, 0], preset: true },
  { name: 'Warm evenings', curve: [3, 1, -1, 1, 2, 3] },
  { name: 'Vocal focus', curve: [-2, 1, 3, 1, -1, 0] },
  { name: 'After hours', curve: [2, -1, -2, -3, -2, 2] },
  { name: 'Open air', curve: [-2, -1, 1, 2, 3, 1] },
  { name: 'Deep listening', curve: [4, -1, -2, 0, 1, 4] },
  { name: 'Quiet desk', curve: [0, 1, 2, 0, -2, 0] },
  { name: 'Late train', curve: [3, 0, -2, 1, 3, 2] },
  { name: 'Wall of sound', curve: [4, 2, -2, 2, 4, 3] },
  { name: 'Podcast', curve: [-3, 1, 4, 2, -1, -2] },
  { name: 'Bright morning', curve: [-1, 0, 1, 3, 4, 0] },
  { name: 'Soft focus', curve: [1, 0, -1, -2, -3, 1] },
];
let chosen = eqs[1], noise = 'ambient', editing = false;

/* ---------- The music, from the page's player ---------- */

const SPECTRUM = [[232, 64, 92], [240, 132, 44], [76, 200, 110], [46, 180, 230], [74, 108, 244], [154, 88, 244], [224, 72, 180]];
const BANDS = SPECTRUM.length, FINE = 48;
const EDGES = [30, 90, 220, 500, 1100, 2500, 6000, 16000];
const fineEdge = (i) => 180 * (20000 / 180) ** (i / FINE);

function spectrumColour(phase) {
  const at = (phase - Math.floor(phase)) * BANDS, i = Math.floor(at) % BANDS, next = SPECTRUM[(i + 1) % BANDS];
  return SPECTRUM[i].map((v, k) => (v + (next[k] - v) * (at - Math.floor(at))) / 255);
}

// Each band moves the lines, and pulls the colour, by how strong it is against what is usual for this music.
// The app learns that over minutes and remembers it. Here it settles in seconds.
function createListener() {
  const mean = [], spread = [], value = Array(BANDS).fill(0), average = Array(BANDS).fill(0);
  let heard = 0;
  return {
    pulse: value, phase: 0.62, energy: 0,
    step(levels, seconds) {
      const loud = Math.max(...levels) > 0.02;
      const count = Math.max(1, Math.ceil(seconds * 120)), dt = seconds / count;
      for (let n = 0; n < count; n++) {
        if (loud) heard += dt;
        const learn = Math.max(dt / heard, dt / 20), ticks = dt * 30;
        let x = 0, y = 0;
        this.energy = 0;
        for (let i = 0; i < BANDS; i++) {
          mean[i] ??= levels[i];
          spread[i] ??= 0.08;
          if (loud) {
            mean[i] += (levels[i] - mean[i]) * learn;
            spread[i] += (Math.abs(levels[i] - mean[i]) - spread[i]) * learn;
          }
          const width = Math.max(0.04, spread[i]), level = levels[i] < 0.02 ? 0 : clamp(0.5 + (levels[i] - mean[i]) / (4 * width), 0, 1);
          average[i] += (level - average[i]) * (1 - 0.98 ** ticks);
          const target = clamp(0.35 * level + 1.6 * Math.max(0, level - average[i]), 0, 1);
          value[i] += (target - value[i]) * (1 - (target > value[i] ? 0.75 : 0.96) ** ticks); // quick to rise, slow to fall
          this.energy += value[i] / BANDS;
          const lift = Math.max(0, (levels[i] - mean[i]) / width), angle = 2 * Math.PI * i / BANDS;
          x += lift * Math.cos(angle); y += lift * Math.sin(angle);
        }
        if (loud && Math.hypot(x, y) > 0.02) {
          let away = Math.atan2(y, x) / (2 * Math.PI) - this.phase;
          away -= Math.floor(away + 0.5);
          if (Math.abs(away) > 0.015) this.phase += away * (1 - Math.exp(-dt / 0.6));
          this.phase -= Math.floor(this.phase);
        }
      }
    },
  };
}
const listener = createListener(), SILENCE = { levels: Array(BANDS).fill(0), fine: Array(FINE).fill(0) };
let music = null; // null when nothing is playing
let quiet = 9, glow = 0; // seconds since the last sound, and how far the light has come up
const fineShown = new Float32Array(FINE);

function hear(now, seconds) {
  let { levels, fine } = music || SILENCE;
  if (music && !levels) {
    // The page can't read the sound (see demos.js), so the app's own demo levels stand in for it.
    levels = Array.from({ length: BANDS }, (_, i) => clamp(0.5 + 0.32 * Math.sin(now * (0.7 + i * 0.37) + i * 1.3) + 0.18 * Math.max(0, Math.sin(now * 2.7 + i)) ** 3, 0, 1));
    fine = Array.from({ length: FINE }, (_, i) => {
      const hertz = Math.sqrt(fineEdge(i) * fineEdge(i + 1));
      let band = 0;
      while (band + 1 < BANDS && hertz >= EDGES[band + 1]) band++;
      return levels[band] * (0.7 + 0.3 * Math.sin(now * 3.1 + i * 0.9));
    });
  }
  listener.step(levels, seconds);
  quiet = !music ? 9 : Math.max(...levels) > 0.02 ? 0 : quiet + seconds; // a short gap in a song isn't the end of it
  glow = clamp(glow + (quiet < 1.5 ? seconds / 0.5 : -seconds / 1.2), 0, 1);
  for (let i = 0; i < FINE; i++) fineShown[i] += (fine[i] - fineShown[i]) * Math.min(1, seconds / (fine[i] > fineShown[i] ? 0.12 : 0.5));
}

/* ---------- The sound lines ---------- */

const LINES = 15, MIDDLE = 7, STEP = 8, PAD = 160;
const away = (line) => Math.abs(line - MIDDLE) / MIDDLE;
const taper = (line) => 1 - 0.86 * ease(clamp((away(line) - 0.1) / 0.9, 0, 1)); // brightest in the middle
const blurOf = (line) => ease(clamp((away(line) - 0.3) / 0.7, 0, 1)); // the outer ones are out of focus
const ALPHA = { ambient: 0.46, cancelling: 0.34, off: 0.05 };
const field = Array.from({ length: LINES }, () => ({ now: [], from: [], to: [], alpha: 0, fromAlpha: 0, toAlpha: 0, points: [] }));
const weights = field.map((_, i) => taper(i));
let stage = { width: 0, height: 0, top: 0 }, blend = 1, ambientMix = 1, sway = Array(BANDS).fill(0), gap = 1, scale = 1, middleY = 0;

function bendAt(curve, x) {
  const at = clamp((x + 1) / 2 * 5 - 0.5, 0, 4), i = Math.min(3, Math.floor(at));
  return curve[i] + (curve[i + 1] - curve[i]) * ease(at - i);
}
// The noise mode sets the lines' character, and the EQ bends every line into its shape.
function offset(line, x) {
  const bend = -5.5 * bendAt(chosen.curve, clamp(x / 640, -1, 1));
  if (noise === 'ambient') return (line - MIDDLE) * 30 * gap + 15 * Math.sin(x * 0.012 + line * 0.7) + bend;
  if (noise === 'off') return bend;
  return (line - MIDDLE) * 26 * gap + 30 * clamp((Math.abs(x) - 300) / 340, 0, 1) ** 1.5 * Math.sin(x * 0.028 + line * 0.7) + bend;
}
function retarget(jump) {
  const count = Math.floor((stage.width + 2 * PAD) / STEP) + 2;
  field.forEach((item, i) => {
    item.to = Array.from({ length: count }, (_, k) => offset(i, (k * STEP - PAD - stage.width / 2) / scale) * scale + middleY);
    item.toAlpha = ALPHA[noise] * taper(i);
    item.from = jump || item.now.length !== count ? item.to : item.now;
    item.now = item.from.slice();
    item.fromAlpha = jump ? item.toAlpha : item.alpha;
  });
  blend = jump || still.matches ? 1 : 0;
}
function layoutStage() {
  const box = $('stage').getBoundingClientRect(), { width, height } = box;
  const bandTop = Math.min(88, height * 0.1), band = height - bandTop - 12;
  // The app's own window is taller than the room here, so the lines are drawn smaller until all of them fit:
  // the outermost is 126 from the middle at the closest spacing, and sways by up to 45.
  scale = Math.min(1, (band / 2 - 12) / (126 + 45));
  gap = clamp(((band / 2 - 12) / scale - 45) / (MIDDLE * 30), 0.6, 1);
  middleY = box.top + bandTop + band / 2;
  stage = { width, height, top: box.top };
  retarget(true);
}
// The lines change shape from the window's edges inwards. Under each part of the sound they stir with it.
function moveLines(now, seconds) {
  blend = Math.min(1, blend + seconds / 0.9);
  ambientMix += ((noise === 'ambient' ? 1 : 0) - ambientMix) * Math.min(1, seconds * 3);
  const { width } = stage, centre = width / 2, follow = 1 - Math.exp(-seconds / 0.09);
  listener.pulse.forEach((v, i) => { sway[i] += (v - sway[i]) * follow; }); // eases each beat in, or the lines tremble
  field.forEach((item, i) => {
    const depth = 1 - 0.3 * blurOf(i);
    for (let k = 0; k < item.now.length; k++) {
      const x = k * STEP - PAD, reach = Math.min(1, Math.abs(x - centre) / centre);
      item.now[k] = item.from[k] + (item.to[k] - item.from[k]) * ease(clamp(blend * 1.4 - 0.4 * (1 - reach), 0, 1));
      const at = clamp(((x - centre) / Math.max(width, 700) + 0.5) * BANDS - 0.5, 0, BANDS - 1.001), band = Math.floor(at);
      const stir = sway[band] + (sway[band + 1] - sway[band]) * ease(at - band);
      const swell = (1 - ambientMix) * Math.sin(x * 0.011 + now * 2 + i * 0.8) + ambientMix * Math.sin(x * 0.023 + now * 2.2 + i * 0.8);
      const lift = depth * (3.2 * Math.sin(x * 0.005 + now * 0.35 + i * 0.6) + Math.min(26, 0.5 + 24 * stir) * swell);
      item.points[k * 2] = x;
      item.points[k * 2 + 1] = item.now[k] + lift * scale;
    }
    item.points.length = item.now.length * 2;
    item.alpha = item.fromAlpha + (item.toAlpha - item.fromAlpha) * ease(blend);
  });
}
function drawStage(pixels) {
  const fade = Math.min(48, stage.height * 0.06), bottom = stage.top + stage.height;
  const colour = [...spectrumColour(listener.phase), ease(glow) * (0.24 + 0.1 * Math.min(1, sway.reduce((a, b) => a + b) / BANDS * 1.4))];
  if (glow > 0) renderer.glow(field.map((item) => item.points), weights, { ...stage, pad: PAD, fades: [fade, Math.min(96, stage.height * 0.12)] }, colour, pixels);
  field.forEach((item, i) => {
    const ink = 0.949 * item.alpha;
    renderer.line(item.points, (1.5 - 0.7 * blurOf(i)) / 2, 0.5 + 5 * blurOf(i), [ink, ink, ink, item.alpha], pixels);
  });
  renderer.draw(pixels, { top: stage.top, bottom, fade });
}

/* ---------- The EQ editor ---------- */

const shown = chosen.curve.slice();
let plot = null, comparing = false, ghost = 0, before = chosen.curve.slice(), undo = [];

function layoutPlot() {
  const box = $('plot').getBoundingClientRect(), narrow = innerWidth < 640;
  const left = box.left + (narrow ? 30 : 44), right = box.right - (narrow ? 6 : 24), top = box.top + 26, floor = box.bottom - 26;
  plot = { left, right, top, floor, box, x: (band) => left + (band + 0.5) * (right - left) / 5, y: (gain) => top + (10 - gain) / 20 * (floor - top) };
  [['+10', 10], ['0', 0], ['−10', -10]].forEach(([text, gain], i) => { $('scale').children[i].style.top = `${plot.y(gain) - box.top}px`; $('scale').children[i].textContent = text; });
  const names = $('values').getBoundingClientRect();
  [...$('values').children].forEach((cell, i) => { cell.style.left = `${plot.x(i) - names.left}px`; });
}
// A smooth line through the bands that never overshoots them.
function smoothPoints(p, steps) {
  const out = [p[0][0], p[0][1]];
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(i + 2, p.length - 1)], low = Math.min(b[1], c[1]), high = Math.max(b[1], c[1]);
    const x1 = b[0] + (c[0] - a[0]) / 6, y1 = clamp(b[1] + (c[1] - a[1]) / 6, low, high), x2 = c[0] - (d[0] - b[0]) / 6, y2 = clamp(c[1] - (d[1] - b[1]) / 6, low, high);
    for (let k = 1; k <= steps; k++) {
      const t = k / steps, u = 1 - t;
      out.push(u * u * u * b[0] + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * c[0], u * u * u * b[1] + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * c[1]);
    }
  }
  return out;
}
const curveLine = (curve) => smoothPoints([[plot.left, plot.y(curve[0])], ...BAND_NAMES.map((_, i) => [plot.x(i), plot.y(curve[i])]), [plot.right, plot.y(curve[4])]], 24);
const tint = (colour, alpha) => [...colour.map((v) => v * alpha), alpha];

function analyserLine() {
  const { left, right, top, floor } = plot, knots = [];
  for (let i = 0; i < FINE; i++) {
    const x = left + (right - left) * (Math.log(Math.sqrt(fineEdge(i) * fineEdge(i + 1)) / 400) / Math.log(2.5) + 0.5) / 5;
    const level = 0.5 * fineShown[i] + 0.25 * fineShown[Math.max(0, i - 1)] + 0.25 * fineShown[Math.min(FINE - 1, i + 1)];
    if (x >= left && x <= right) knots.push([x, floor - clamp(level, 0, 1) * (floor - top) * 0.6]);
  }
  const [a, b] = knots;
  knots.unshift([left, clamp(a[1] - 0.5 * (b[1] - a[1]) / (b[0] - a[0]) * (a[0] - left), top, floor)]);
  knots.push([right, knots[knots.length - 1][1]]);
  return smoothPoints(knots, 8);
}
function dashes(points, colour, pixels) {
  let along = 0, piece = [];
  for (let k = 0; k < points.length; k += 2) {
    if (k) along += Math.hypot(points[k] - points[k - 2], points[k + 1] - points[k - 1]);
    if (along % 12 < 7) piece.push(points[k], points[k + 1]);
    if (along % 12 >= 7 || k + 2 >= points.length) { renderer.line(piece, 0.8, 0, colour, pixels); piece = []; }
  }
}
function drawEditor(pixels, seconds) {
  const { left, right, top, floor } = plot, zero = plot.y(0), lit = ease(glow), colour = spectrumColour(listener.phase);
  const soft = colour.map((v) => 1 + (v - 1) * lit); // white in silence
  [[top, 0.07], [zero, 0.16], [floor, 0.07]].forEach(([y, a]) => renderer.line([left, y, right, y], 0.5, 0, [a, a, a, a], pixels));
  if (lit > 0) {
    const analyser = analyserLine();
    renderer.fill(analyser, floor, tint(colour, 0.13 * lit), tint(colour, 0.01 * lit), pixels);
    renderer.line(analyser, 0.6, 1.5, tint(colour, 0.3 * lit), pixels);
  }
  const curve = curveLine(shown);
  renderer.fill(curve, zero, tint(soft, 0.1 + 0.1 * lit), [0, 0, 0, 0], pixels);
  renderer.line(curve, 1, 22, tint(colour, 0.16 * lit), pixels);
  renderer.line(curve, 1, 6, tint(colour, 0.38 * lit), pixels);
  renderer.line(curve, 0.75, 0, [0.949, 0.949, 0.949, 1], pixels);
  ghost = still.matches ? Number(comparing) : clamp(ghost + (comparing ? 1 : -1) * seconds / 0.15, 0, 1);
  if (ghost > 0) { const a = 0.6 * ease(ghost); dashes(smoothPoints([[plot.left, plot.y(before[0])], ...BAND_NAMES.map((_, i) => [plot.x(i), plot.y(before[i])]), [plot.right, plot.y(before[4])]], 60), [0.95 * a, 0.95 * a, 0.95 * a, a], pixels); }
  renderer.draw(pixels, { left, right, side: 24 });
  placeHandles();
  $('bass-glow').style.setProperty('--tint', soft.map((v) => Math.round(v * 255)).join(' '));
  $('bass-glow').style.setProperty('--strong', 0.22 + 0.3 * lit);
}
function placeHandles() {
  handles.forEach((handle, i) => { handle.style.transform = `translate(${plot.x(i) - plot.box.left}px, ${plot.y(shown[i]) - plot.box.top}px)`; });
  const zero = plot.y(0) - plot.box.top, y = plot.y(shown[5]) - plot.box.top, up = y <= zero;
  $('bass-zero').style.top = `${zero}px`;
  $('bass-knob').style.transform = `translate(0, ${y}px)`;
  Object.assign($('bass-glow').style, { top: `${Math.min(y, zero)}px`, height: `${Math.abs(y - zero)}px` });
  $('bass-glow').classList.toggle('down', !up);
}
const signed = (v) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');
function showValues() {
  chosen.curve.forEach((v, i) => {
    $(i < 5 ? `value-${i}` : 'bass-value').textContent = signed(v);
    const slider = i < 5 ? handles[i] : $('bass-knob');
    slider.setAttribute('aria-valuenow', v);
    slider.setAttribute('aria-valuetext', signed(v));
  });
  $('undo').disabled = !undo.length;
}
// The editor saves as you go. A Sony preset is never changed: the first change continues on a copy of it.
function edit(band, value) {
  value = clamp(Math.round(value), -10, 10);
  if (value === chosen.curve[band]) return;
  if (chosen.preset) {
    const copy = { name: `${chosen.name} (mine)`, curve: chosen.curve.slice() };
    eqs.splice(eqs.indexOf(chosen) + 1, 0, copy);
    chosen = copy;
    $('eq-name').textContent = copy.name;
    buildTiles();
  }
  chosen.curve[band] = value;
  showValues();
  tell();
  wake();
}
const remember = () => { undo.push(chosen.curve.slice()); };
const forget = () => { if (undo.length && undo[undo.length - 1].every((v, i) => v === chosen.curve[i])) undo.pop(); showValues(); };

function drag(element, bandOf) {
  element.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    const band = bandOf(event);
    if (band < 0) return;
    event.preventDefault();
    event.stopPropagation();
    const slider = band < 5 ? handles[band] : $('bass-knob');
    slider.focus({ preventScroll: true, focusVisible: false });
    slider.setPointerCapture(event.pointerId);
    remember();
    const move = (e) => edit(band, 10 - (e.clientY - plot.top) / (plot.floor - plot.top) * 20);
    move(event);
    const end = () => { slider.removeEventListener('pointermove', move); slider.removeEventListener('lostpointercapture', end); forget(); };
    slider.addEventListener('pointermove', move);
    slider.addEventListener('lostpointercapture', end);
  });
}
function keys(slider, band) {
  slider.addEventListener('keydown', (event) => {
    const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 3, PageDown: -3, Home: -20, End: 20 }[event.key];
    if (!by) return;
    event.preventDefault();
    remember();
    edit(band, chosen.curve[band] + by);
    forget();
  });
}
const handles = BAND_NAMES.map((name, i) => {
  const handle = Object.assign(document.createElement('div'), { className: 'handle', tabIndex: 0 });
  Object.entries({ role: 'slider', 'aria-label': name, 'aria-orientation': 'vertical', 'aria-valuemin': -10, 'aria-valuemax': 10 }).forEach(([k, v]) => handle.setAttribute(k, v));
  $('plot').append(handle);
  $('values').insertAdjacentHTML('beforeend', `<div><b id="value-${i}"></b><span>${name}</span></div>`);
  drag(handle, () => i);
  keys(handle, i);
  return handle;
});
// With a mouse, anywhere in the graph moves the nearest band. Touch has to start on a handle, so the page can still scroll.
drag($('plot'), (event) => (event.pointerType === 'mouse' ? clamp(Math.floor((event.clientX - plot.left) / (plot.right - plot.left) * 5), 0, 4) : -1));
drag($('bass-knob'), () => 5);
drag($('bass'), (event) => (event.pointerType === 'mouse' ? 5 : -1));
keys($('bass-knob'), 5);

$('undo').addEventListener('click', () => {
  if (!undo.length) return;
  chosen.curve = undo.pop();
  showValues();
  tell();
  wake();
  if ($('undo').disabled) handles[0].focus({ preventScroll: true });
});
function compare(on) {
  if (on === comparing) return;
  comparing = on;
  $('compare').classList.toggle('held', on);
  tell();
  wake();
}
$('compare').addEventListener('pointerdown', (event) => { $('compare').setPointerCapture(event.pointerId); compare(true); });
$('compare').addEventListener('lostpointercapture', () => compare(false));
$('compare').addEventListener('keydown', (event) => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); compare(true); } });
['keyup', 'blur'].forEach((type) => $('compare').addEventListener(type, () => compare(false)));
$('compare').addEventListener('contextmenu', (event) => event.preventDefault());

/* ---------- The main screen and the library ---------- */

function miniCurve(curve) {
  const y = (v) => 17 - v * 1.4, line = smoothPoints([[2, y(curve[0])], ...BAND_NAMES.map((_, i) => [13 + i * 23, y(curve[i])]), [116, y(curve[4])]], 8);
  return `M${line.map((v) => v.toFixed(1)).join(' ')}`;
}
function tile(eq) {
  const button = Object.assign(document.createElement('button'), { type: 'button', className: 'tile' });
  button.innerHTML = `${eq.preset ? '<small>Sony preset</small>' : ''}<svg viewBox="0 0 118 34"><path d="${miniCurve(eq.curve)}"/></svg><svg class="pencil" viewBox="0 0 24 24"><path d="M4 20l1.2-4.6L16.6 4a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.6 18.8zM14.5 6l3.5 3.5"/></svg><span></span>`;
  button.lastChild.textContent = eq.name;
  button.addEventListener('click', () => (eq === chosen ? openEditor() : choose(eq)));
  button.eq = eq;
  return button;
}
function buildTiles() {
  $('bank').querySelectorAll('.tile').forEach((old) => old.remove());
  $('bank').append(...eqs.slice(0, BANK).map(tile));
  $('library-main').replaceChildren(...eqs.slice(0, BANK).map(tile));
  $('library-rest').replaceChildren(...eqs.slice(BANK).map(tile));
  $('all-label').textContent = `All ${eqs.length}`;
  showChosen(false);
}
function slide(pill, to, animate) {
  pill.hidden = !to;
  if (!to) return;
  if (!animate) pill.style.transition = 'none';
  Object.assign(pill.style, { width: `${to.offsetWidth}px`, transform: `translateX(${to.offsetLeft}px)` });
  if (!animate) { void pill.offsetWidth; pill.style.transition = ''; }
}
function showChosen(animate) {
  document.querySelectorAll('.tile').forEach((button) => {
    const on = button.eq === chosen;
    button.setAttribute('aria-pressed', on);
    button.title = on ? 'Edit this EQ' : '';
  });
  slide($('bank-pill'), [...$('bank').querySelectorAll('.tile')].find((button) => button.eq === chosen), animate);
  slide($('noise-pill'), $('noise').querySelector('[aria-pressed="true"]'), animate);
}
function choose(eq) {
  chosen = eq;
  showChosen(true);
  retarget(false);
  tell();
  wake();
}
$('noise').querySelectorAll('button').forEach((button) => button.addEventListener('click', () => {
  if (noise === button.dataset.noise) return;
  noise = button.dataset.noise;
  $('noise').querySelectorAll('button').forEach((other) => other.setAttribute('aria-pressed', other === button));
  showChosen(true);
  retarget(false);
  wake();
}));

function openLibrary(open) {
  document.body.classList.toggle('library-open', open);
  $('library').inert = !open;
  $('main').inert = open;
  (open ? $('library-close') : $('all')).focus({ preventScroll: true });
}
$('all').addEventListener('click', () => openLibrary(true));
$('library-close').addEventListener('click', () => openLibrary(false));

function openEditor() {
  if (document.body.classList.contains('library-open')) openLibrary(false);
  editing = true;
  undo = [];
  before = chosen.curve.slice();
  shown.splice(0, 6, ...chosen.curve);
  $('eq-name').textContent = chosen.name;
  document.body.classList.add('editing');
  $('main').inert = true;
  $('editor').inert = false;
  showValues(); // before the layout: the numbers set the graph's height
  layoutPlot();
  handles[0].focus({ preventScroll: true });
  wake();
}
function closeEditor() {
  editing = false;
  document.body.classList.remove('editing');
  $('editor').inert = true;
  $('main').inert = false;
  buildTiles();
  retarget(false);
  $('bank').querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  wake();
}
$('back').addEventListener('click', closeEditor);
addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (editing) closeEditor(); else if (document.body.classList.contains('library-open')) openLibrary(false);
});

/* ---------- The page around it ---------- */

// Says which EQ is playing, so the page's music follows it.
const tell = () => { if (parent !== window) parent.postMessage({ from: 'bandwave', curve: comparing ? before : chosen.curve }, '*'); };
const numbers = (list, count) => Array.isArray(list) && list.length === count && list.every(Number.isFinite);
addEventListener('message', (event) => {
  if (event.source !== parent) return;
  if (event.data?.type === 'zoom' && event.data.zoom > 0) { zoom = event.data.zoom; wake(); }
  if (event.data?.type !== 'music') return;
  const { levels: bands, fine: detail, playing } = event.data;
  if (!playing) music = null;
  else if (!bands) music = {};
  else if (numbers(bands, BANDS) && numbers(detail, FINE)) music = { levels: bands, fine: detail };
  wake();
});

/* ---------- Drawing ---------- */

const renderer = createLines($('canvas'));
let last = 0, clock = 40, seen = true, queued = 0, resting = true, zoom = 1; // zoom: how much larger the page shows this window

function frame(time) {
  queued = 0;
  const seconds = resting ? 1 / 60 : Math.min(0.1, (time - last) / 1000);
  if (seconds < 0.007 && !still.matches) { wake(); return; } // no need to draw more than about 140 times a second
  last = time;
  if (still.matches) glow = Number(Boolean(music));
  else { hear(clock, seconds); clock += seconds * ease(glow); } // the lines slow down and rest once the music stops
  const follow = still.matches ? 1 : 1 - Math.exp(-seconds / 0.07), target = comparing ? before : chosen.curve;
  for (let i = 0; i < 6; i++) shown[i] += (target[i] - shown[i]) * (editing ? follow : 1);
  if (renderer) {
    const pixels = renderer.begin(innerWidth, innerHeight, zoom);
    if (editing) drawEditor(pixels, seconds); else { moveLines(clock, seconds); drawStage(pixels); }
    renderer.dither();
  } else if (editing) placeHandles();
  const settling = editing
    ? ghost !== Number(comparing) || shown.some((v, i) => Math.abs(v - target[i]) > 0.01)
    : blend < 1 || Math.abs(ambientMix - Number(noise === 'ambient')) > 0.002;
  resting = still.matches || !(music || glow > 0 || Math.max(...listener.pulse) > 0.002 || settling);
  if (seen && !resting) wake();
}
function wake() { queued ||= requestAnimationFrame(frame); }

buildTiles();
new ResizeObserver(() => { layoutStage(); if (editing) layoutPlot(); showChosen(false); wake(); }).observe(document.body);
new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; if (seen) wake(); }).observe(document.body);
still.addEventListener('change', wake);
document.fonts?.ready.then(() => showChosen(false));
tell();
