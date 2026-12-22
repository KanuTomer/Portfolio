/* Connects the page to the real apps running inside it. */

const byId = (id) => document.getElementById(id);

/* ---------- Desktop windows, scaled to the space there is ---------- */

const phone = matchMedia('(max-width: 600px), (max-width: 1099px) and (max-height: 500px)'); // the same rule as in styles.css
const isPhone = () => phone.matches;
const LARGEST = 1.6; // on big monitors apps grow too, up to this

// data-width and data-height are the least room an app needs. With less, it is drawn smaller; with much more, larger.
// On phones it stops shrinking at half size, and wide apps scroll sideways instead. data-narrow is the least width
// for an app that has a phone layout of its own.
function fillWindow(box) {
  const frame = box.querySelector('iframe'), { width, height, narrow } = box.dataset;
  const fit = () => {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    const least = Number((isPhone() && narrow) || width);
    const scale = isPhone() ? Math.max(0.5, Math.min(1, w / least)) : Math.min(LARGEST, Math.max(Math.min(1, w / least, h / Number(height)), Math.min(w / least, h / Number(height)) * 0.85));
    frame.style.cssText = `width:${Math.max(least, w / scale)}px;height:${h / scale}px;transform:scale(${scale})`;
  };
  new ResizeObserver(() => requestAnimationFrame(fit)).observe(box);
}

/* ---------- Neural routing: the same problem, three solvers ---------- */

function routingApp() {
  const app = byId('routing-app'), frame = app.querySelector('iframe'), buttons = [...app.querySelectorAll('button')];
  fillWindow(app.querySelector('.scaled'));
  buttons.forEach((button) => button.addEventListener('click', () => {
    buttons.forEach((b) => b.setAttribute('aria-pressed', b === button));
    // replace() keeps this out of the browser's history, so Back still leaves the page.
    frame.contentWindow.location.replace(new URL(button.dataset.src, document.baseURI).href);
  }));
}

/* ---------- LogiQuery: the live app, on request ---------- */

// LogiQuery scrolls to its newest answer as it loads, and that scroll carries over to this page,
// so it only loads once someone asks for it, and the page holds still while it does.
function logiqueryApp() {
  const poster = document.querySelector('#logiquery-app .poster');
  poster.querySelector('button').addEventListener('click', () => {
    const frame = Object.assign(document.createElement('iframe'), { className: 'logiquery-frame', src: 'https://logiquery.vercel.app', title: 'LogiQuery' });
    const top = scrollY;
    const hold = () => scrollTo({ top, behavior: 'instant' });
    const release = () => removeEventListener('scroll', hold);
    addEventListener('scroll', hold);
    ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((type) => addEventListener(type, release, { once: true, passive: true }));
    frame.addEventListener('load', () => setTimeout(release, 2000));
    poster.replaceWith(frame);
    frame.focus({ preventScroll: true });
  });
}

/* ---------- Tribit Connect: music that follows the app's EQ ---------- */

const BANDS = [80, 150, 300, 600, 1200, 2500, 5000, 9000, 13000];
const EQ_RANGE = 8;

// A small looping tune, synthesised so there is no audio file to load.
function createPlayer(gains) {
  const audio = new (window.AudioContext || window.webkitAudioContext)();
  const mix = new GainNode(audio, { gain: 0.42 });
  const filters = BANDS.map((frequency, i) => new BiquadFilterNode(audio, { type: 'peaking', frequency, Q: 1.3, gain: gains[i] }));
  const limiter = new DynamicsCompressorNode(audio, { threshold: -10, ratio: 8 });
  const out = new GainNode(audio, { gain: 0 });
  const analyser = new AnalyserNode(audio, { fftSize: 2048, smoothingTimeConstant: 0.82 });
  [mix, ...filters, limiter, out, analyser, audio.destination].reduce((a, b) => a.connect(b));

  const noise = new AudioBuffer({ length: audio.sampleRate, sampleRate: audio.sampleRate });
  noise.getChannelData(0).forEach((_, i, data) => { data[i] = Math.random() * 2 - 1; });
  const pitch = (midi) => 440 * 2 ** ((midi - 69) / 12);

  function voice(type, frequency, at, length, level, cutoff) {
    const osc = new OscillatorNode(audio, { type, frequency });
    const filter = new BiquadFilterNode(audio, { type: 'lowpass', frequency: cutoff });
    const env = new GainNode(audio, { gain: 0 });
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(level, at + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0008, at + length);
    osc.connect(filter).connect(env).connect(mix);
    osc.start(at);
    osc.stop(at + length + 0.02);
    return osc;
  }
  function hit(at, length, level, type, frequency) {
    const source = new AudioBufferSourceNode(audio, { buffer: noise });
    const filter = new BiquadFilterNode(audio, { type, frequency });
    const env = new GainNode(audio, { gain: level });
    env.gain.setValueAtTime(level, at);
    env.gain.exponentialRampToValueAtTime(0.0008, at + length);
    source.connect(filter).connect(env).connect(mix);
    source.start(at, Math.random() * 0.5, length + 0.02);
  }

  const chords = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 60, 64], [55, 59, 62, 65]];
  const roots = [33, 29, 36, 31];
  const sixteenth = 60 / 94 / 4;
  let step = 0, nextAt = 0, timer = 0, wanted = false;

  function play(s, at) {
    const bar = Math.floor(s / 16) % 4, beat = s % 16;
    if (beat === 0) chords[bar].forEach((m) => voice('sawtooth', pitch(m), at, sixteenth * 15, 0.055, 2600));
    if (beat % 8 === 0 || beat === 10) {
      voice('sine', 150, at, 0.32, 0.75, 1200).frequency.exponentialRampToValueAtTime(42, at + 0.13);
    }
    if (beat === 4 || beat === 12) hit(at, 0.17, 0.3, 'bandpass', 1900);
    if (beat % 2 === 0) hit(at, beat % 4 === 2 ? 0.09 : 0.035, 0.13, 'highpass', 7500);
    if ([0, 3, 6, 11].includes(beat)) voice('triangle', pitch(roots[bar]), at, sixteenth * 2.6, 0.5, 700);
    if ([2, 5, 7, 10, 13, 15].includes(beat)) voice('triangle', pitch(chords[bar][(s * 3) % 4] + 12), at, 0.3, 0.13, 6000);
  }
  function schedule() {
    while (nextAt < audio.currentTime + 0.35) {
      play(step, nextAt);
      nextAt += sixteenth;
      step = (step + 1) % 64;
    }
  }

  return {
    analyser,
    setBand: (i, gain) => filters[i].gain.setTargetAtTime(gain, audio.currentTime, 0.03),
    async start() {
      wanted = true;
      await audio.resume();
      if (!wanted) return; // stopped again while the audio was waking up
      nextAt = Math.max(nextAt, audio.currentTime + 0.05);
      out.gain.setTargetAtTime(0.85, audio.currentTime, 0.03);
      schedule();
      clearInterval(timer);
      timer = setInterval(schedule, 90);
    },
    stop() {
      wanted = false;
      clearInterval(timer);
      out.gain.setTargetAtTime(0, audio.currentTime, 0.04);
      timer = 0;
      setTimeout(() => { if (!timer) audio.suspend(); }, 300);
    },
  };
}

function tribitApp() {
  const app = byId('tribit-app'), frame = app.querySelector('iframe'), button = byId('eq-play');
  let gains = BANDS.map(() => 0), player = null, playing = false, timer = 0, bins = null;
  fillWindow(app.querySelector('.scaled'));

  addEventListener('message', (event) => {
    if (event.source !== frame.contentWindow || event.data?.from !== 'tribit') return;
    const bands = event.data.bands;
    if (!Array.isArray(bands) || bands.length !== BANDS.length || !bands.every(Number.isFinite)) return;
    gains = bands.map((g) => Math.max(-EQ_RANGE, Math.min(EQ_RANGE, g)));
    gains.forEach((g, i) => player?.setBand(i, g));
  });

  function sendSpectrum() {
    player.analyser.getByteFrequencyData(bins);
    const hertz = player.analyser.context.sampleRate / 2 / bins.length;
    const bands = BANDS.map((hz) => bins[Math.min(bins.length - 1, Math.round(hz / hertz))] / 255);
    frame.contentWindow.postMessage({ type: 'spectrum', playing: true, bands }, '*');
  }
  function setPlaying(on) {
    if (on === playing) return;
    playing = on;
    button.textContent = on ? 'Stop music' : 'Play music';
    clearInterval(timer);
    if (on) {
      player ||= createPlayer(gains);
      gains.forEach((g, i) => player.setBand(i, g));
      bins ||= new Uint8Array(player.analyser.frequencyBinCount);
      player.start();
      timer = setInterval(sendSpectrum, 50);
    } else {
      player.stop();
      frame.contentWindow.postMessage({ type: 'spectrum', playing: false }, '*');
    }
  }
  button.addEventListener('click', () => setPlaying(!playing));
  // Never keep playing where nobody can see the stop button.
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPlaying(false); });
  new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) setPlaying(false); }).observe(app);
}

/* ---------- PresenterAI: questions from the page ---------- */

function presenterApp() {
  const app = byId('presenter-app'), frame = app.querySelector('iframe');
  const desk = app.querySelector('.desk'), box = desk.querySelector('.scaled');
  const TALLEST = 540; // room for the longest answer, so the scale never changes between questions
  let height = 221;
  function fit() {
    const space = getComputedStyle(desk);
    const w = desk.clientWidth - 2 * parseFloat(space.paddingLeft), h = desk.clientHeight - 2 * parseFloat(space.paddingTop);
    const width = isPhone() ? 460 : 760;
    const scale = isPhone() ? Math.min(1, w / width) : Math.min(LARGEST, w / width, h / TALLEST);
    box.style.width = `${width * scale}px`;
    box.style.height = `${height * scale}px`;
    frame.style.cssText = `width:${width}px;height:${height}px;transform:scale(${scale})`;
  }
  let deskWidth = 0, deskHeight = 0;
  new ResizeObserver(() => requestAnimationFrame(() => {
    if (desk.clientWidth === deskWidth && (isPhone() || desk.clientHeight === deskHeight)) return;
    deskWidth = desk.clientWidth; deskHeight = desk.clientHeight;
    fit();
  })).observe(desk);
  // The desktop app resizes its window to fit the answer; this does the same.
  addEventListener('message', (event) => {
    if (event.source !== frame.contentWindow || event.data?.from !== 'presenter') return;
    height = Math.max(180, Math.min(900, Number(event.data.height) || 0));
    fit();
  });
  app.querySelectorAll('.chips button').forEach((button) => {
    button.addEventListener('click', () => frame.contentWindow.postMessage({ ask: button.textContent }, '*'));
  });
}

/* ---------- GA truck loading: replay the load box by box ---------- */

function loadReplay() {
  const box = byId('load'), button = box.querySelector('button'), slider = box.querySelector('input');
  const cargo = [...box.querySelectorAll('.cargo')];
  let timer = 0;
  slider.max = cargo.length;

  function show(count) {
    slider.value = count;
    slider.style.setProperty('--done', `${(count / cargo.length) * 100}%`);
    cargo.forEach((item, i) => item.classList.toggle('away', i >= count));
  }
  function setPlaying(on) {
    clearInterval(timer);
    box.classList.toggle('playing', on);
    button.setAttribute('aria-label', on ? 'Pause the loading' : 'Play the loading');
    if (on) {
      timer = setInterval(() => {
        const next = Number(slider.value) + 1;
        show(next);
        if (next >= cargo.length) setPlaying(false);
      }, 380);
    }
  }
  button.addEventListener('click', () => {
    const start = !box.classList.contains('playing');
    if (start && Number(slider.value) >= cargo.length) show(0);
    setPlaying(start);
  });
  slider.addEventListener('input', () => { setPlaying(false); show(Number(slider.value)); });
  show(cargo.length);
}

// One broken demo must not take the others down with it.
[routingApp, logiqueryApp, tribitApp, presenterApp, loadReplay].forEach((start) => {
  try { start(); } catch (error) { console.error(error); }
});

// The windows above change height as they are fitted, so a link straight to a section is lined up again.
addEventListener('load', () => {
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
});
