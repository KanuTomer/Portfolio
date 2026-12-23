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

/* ---------- LogiQuery: the live app ---------- */

function logiqueryApp() {
  fillWindow(byId('logiquery-app').querySelector('.scaled'));
}

/* ---------- Bandwave: music that follows the app's EQ ---------- */

const BANDS = [400, 1000, 2500, 6300, 16000]; // then Clear Bass
const EQ_RANGE = 10;

// The music. To change it, replace music.mp3 in this folder with any other MP3 of the same name.
// Opened straight from the folder, browsers let a page play a file but not change how it sounds, so there the EQ works
// on the published copy of the song. Without a connection, the file plays as it is.
const TRACK = 'music.mp3', LOCAL = location.protocol === 'file:', PUBLISHED = 'https://kanutomer.github.io/Portfolio/';

function createPlayer(gains, onMissing) {
  const track = new Audio();
  if (LOCAL) track.crossOrigin = 'anonymous';
  track.src = LOCAL ? PUBLISHED + TRACK : TRACK;
  track.loop = true;
  let plain = null, on = false; // plain: the file itself, without the EQ
  track.addEventListener('error', () => {
    if (!LOCAL) { onMissing(); return; }
    plain = new Audio(TRACK);
    plain.loop = true;
    plain.addEventListener('error', onMissing);
    if (on) play();
  });
  const play = () => (plain || track).play().catch(() => {}); // stopped before it began, or missing (handled above)

  const audio = new (window.AudioContext || window.webkitAudioContext)();
  const source = new MediaElementAudioSourceNode(audio, { mediaElement: track });
  const room = new GainNode(audio, { gain: 0.6 }); // so that raising a band doesn't distort
  const filters = BANDS.map((frequency, i) => new BiquadFilterNode(audio, { type: 'peaking', frequency, Q: 1, gain: gains[i] }));
  filters.push(new BiquadFilterNode(audio, { type: 'lowshelf', frequency: 110, gain: gains[5] }));
  const limiter = new DynamicsCompressorNode(audio, { threshold: -6, ratio: 12 });
  const out = new GainNode(audio, { gain: 0 });
  [source, room, ...filters, limiter, out, audio.destination].reduce((a, b) => a.connect(b));
  const analyser = new AnalyserNode(audio, { fftSize: 2048, smoothingTimeConstant: 0 });
  source.connect(analyser); // before the EQ, as in the app: the EQ itself happens in the earbuds
  let pause = 0;

  return {
    get analyser() { return plain ? null : analyser; },
    setBand: (i, gain) => filters[i].gain.setTargetAtTime(gain, audio.currentTime, 0.03),
    start() {
      clearTimeout(pause);
      on = true;
      audio.resume();
      play();
      out.gain.setTargetAtTime(0.9, audio.currentTime, 0.03);
    },
    stop() {
      on = false;
      plain?.pause();
      out.gain.setTargetAtTime(0, audio.currentTime, 0.04);
      pause = setTimeout(() => { track.pause(); audio.suspend(); }, 250);
    },
    close() { clearTimeout(pause); audio.close(); },
  };
}

// What the app hears: the loudest part of each band, from -55 to -10 dB as 0 to 1.
const LEVEL_EDGES = [30, 90, 220, 500, 1100, 2500, 6000, 16000];
const FINE_EDGES = Array.from({ length: 49 }, (_, i) => 180 * (20000 / 180) ** (i / 48));

function bandwaveApp() {
  const app = byId('bandwave-app'), frame = app.querySelector('iframe'), button = byId('eq-play');
  let gains = [0, 0, 0, 0, 0, 0], player = null, playing = false, timer = 0, bins = null;
  fillWindow(app.querySelector('.scaled'));
  // Its lines are drawn for the exact size they are shown at.
  const sendZoom = () => { if (frame.offsetWidth) frame.contentWindow.postMessage({ type: 'zoom', zoom: new DOMMatrix(getComputedStyle(frame).transform).a }, '*'); };
  new ResizeObserver(sendZoom).observe(frame);

  addEventListener('message', (event) => {
    if (event.source !== frame.contentWindow || event.data?.from !== 'bandwave') return;
    sendZoom();
    const { curve } = event.data;
    if (!Array.isArray(curve) || curve.length !== gains.length || !curve.every(Number.isFinite)) return;
    gains = curve.map((g) => Math.max(-EQ_RANGE, Math.min(EQ_RANGE, g)));
    gains.forEach((g, i) => player?.setBand(i, g));
  });

  function sendLevels() {
    if (!player.analyser) { frame.contentWindow.postMessage({ type: 'music', playing: true }, '*'); return; }
    bins ||= new Float32Array(player.analyser.frequencyBinCount);
    player.analyser.getFloatFrequencyData(bins);
    const hertz = player.analyser.context.sampleRate / player.analyser.fftSize;
    const levels = (edges) => edges.slice(1).map((edge, i) => {
      const from = Math.max(1, Math.floor(edges[i] / hertz)), to = Math.min(bins.length - 1, Math.max(from, Math.floor(edge / hertz)));
      let peak = -200;
      for (let k = from; k <= to; k++) peak = Math.max(peak, bins[k]);
      return Math.max(0, Math.min(1, (peak + 13.5 + 55) / 45)); // the browser's window reads 13.5 dB lower than the app's
    });
    frame.contentWindow.postMessage({ type: 'music', playing: true, levels: levels(LEVEL_EDGES), fine: levels(FINE_EDGES) }, '*');
  }
  function setPlaying(on) {
    if (on === playing) return;
    playing = on;
    button.textContent = on ? 'Stop music' : 'Play music';
    clearInterval(timer);
    if (on) {
      player ||= createPlayer(gains, () => {
        setPlaying(false);
        player?.close();
        player = null; // the next press starts afresh
        button.textContent = 'Couldn’t load. Try again';
      });
      gains.forEach((g, i) => player.setBand(i, g));
      player.start();
      timer = setInterval(sendLevels, 25);
    } else {
      player.stop();
      frame.contentWindow.postMessage({ type: 'music', playing: false }, '*');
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
  let height = 221, ready = false, early = '';
  function fit() {
    const space = getComputedStyle(desk);
    const w = desk.clientWidth - 2 * parseFloat(space.paddingLeft), h = desk.clientHeight - 2 * parseFloat(space.paddingTop);
    const width = isPhone() ? 370 : 760;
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
    if (event.data.ready) { ready = true; if (early) ask(early); return; }
    height = Math.max(180, Math.min(900, Number(event.data.height) || 0));
    fit();
  });
  const ask = (question) => frame.contentWindow.postMessage({ ask: question }, '*');
  app.querySelectorAll('.chips button').forEach((button) => {
    button.addEventListener('click', () => {
      frame.loading = 'eager';
      ask(button.textContent);
      if (!ready) early = button.textContent; // nobody may be there to hear it yet, so it is asked again then
    });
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
[routingApp, logiqueryApp, bandwaveApp, presenterApp, loadReplay].forEach((start) => {
  try { start(); } catch (error) { console.error(error); }
});

// The windows above change height as they are fitted, so a link straight to a section is lined up again.
addEventListener('load', () => {
  if (FRESH && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
});

/* ---------- Apps load before they are needed ---------- */

// A menu link opens its project at once, so its app should already be there. This site's own apps load in quiet
// moments. LogiQuery wakes a server, so it waits until someone points at its link or scrolls near it.
(() => {
  const ready = (frame) => { if (frame) frame.loading = 'eager'; };
  const frameOf = (link) => document.querySelector(link.hash)?.nextElementSibling?.querySelector('iframe');
  document.querySelectorAll('.road a').forEach((link) => ['pointerenter', 'focus'].forEach((type) => link.addEventListener(type, () => ready(frameOf(link)), { once: true })));
  const quiet = window.requestIdleCallback || ((run) => setTimeout(run, 300));
  addEventListener('load', () => ['routing-app', 'bandwave-app', 'presenter-app'].forEach((id, i) => {
    setTimeout(() => quiet(() => ready(byId(id).querySelector('iframe')), { timeout: 3000 }), 3200 + i * 900);
  }));
})();
