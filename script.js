/* ---------- Hero: an isometric truck, one box per project ---------- */

const UNIT = 64;
const COS = 0.866;
const SIN = 0.5;

// x runs along the truck, y across it (towards the viewer), z is up.
const point = (x, y, z) => [(x - y) * UNIT * COS, (x + y) * UNIT * SIN - z * UNIT];
const pts = (...corners) => corners.map((c) => point(...c).map((n) => n.toFixed(1)).join(',')).join(' ');

// Listed back to front, which is also the drawing order.
const BOXES = [
  { at: [0, 0, 0], size: [2.2, 1.1, 1.3], label: 'front', href: '#neural', name: 'Neural truck routing', note: 'Delivery routes where every truck’s boxes must physically fit.' },
  { at: [0, 0, 1.3], size: [1.6, 1.1, 0.55], label: 'top', href: '#ga', name: 'GA loading', note: 'A genetic algorithm that packs trucks, shown in 3D.' },
  { at: [2.2, 0, 0], size: [1.6, 1.1, 1.5], label: 'top', href: '#logiquery', name: 'LogiQuery', note: 'Logistics questions in plain English, answered with SQL.' },
  { at: [3.8, 0, 0], size: [1.2, 1.1, 1.1], label: 'top', href: '#snapbot', name: 'SnapBot', note: 'A website chatbot that cites its sources.' },
  { at: [0, 1.1, 0], size: [1.5, 0.9, 1], label: 'front', href: '#tribit', name: 'Tribit Connect', note: 'A nine-band speaker EQ on a reverse-engineered protocol.' },
  { at: [1.5, 1.1, 0], size: [1.1, 0.9, 0.7], label: 'front', href: '#bandwave', name: 'Bandwave', note: 'Sony earbud controls for Windows.' },
  { at: [2.6, 1.1, 0], size: [1.4, 0.9, 1], label: 'front', href: '#presenter', name: 'PresenterAI', note: 'A presentation copilot that searches your own documents.' },
  { at: [4, 1.1, 0], size: [1, 0.9, 0.75], label: 'front', href: '#lexora', name: 'Lexora', note: 'A shared study library for college classes.' },
];

function block([x, y, z], [w, d, h], [top, front, side]) {
  const X = x + w, Y = y + d, Z = z + h;
  return `<polygon fill="${top}" points="${pts([x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z])}"/>`
    + `<polygon fill="${front}" points="${pts([x, Y, Z], [X, Y, Z], [X, Y, z], [x, Y, z])}"/>`
    + `<polygon fill="${side}" points="${pts([X, y, Z], [X, Y, Z], [X, Y, z], [X, y, z])}"/>`;
}

function boxLabel({ at: [x, y, z], size: [w, d, h], label, name }) {
  const onTop = label === 'top';
  // The neural box is mostly hidden by the row in front, so front labels hug the top edge.
  const [px, py] = onTop ? point(x + 0.12, y + d * 0.62, z + h) : point(x + 0.1, y + d, z + h - 0.24);
  const matrix = onTop ? [COS, SIN, -COS, SIN, px, py] : [COS, SIN, 0, 1, px, py];
  return `<text transform="matrix(${matrix.map((n) => n.toFixed(3)).join(' ')})">${name}</text>`;
}

function wheel(x) {
  const [px, py] = point(x, 2, -0.22);
  const a = (UNIT * COS).toFixed(2), b = (UNIT * SIN).toFixed(2);
  return `<g transform="matrix(${a} ${b} 0 ${-UNIT} ${px.toFixed(1)} ${py.toFixed(1)})" stroke="none">`
    + '<circle r=".34" fill="#14213D"/><circle r=".15" fill="#D3DCE7"/></g>';
}

function drawTruck(svg, note) {
  const cardboard = ['#E9C08A', '#D09A5B', '#AF7738'];
  const cab = ['#33466F', '#233560', '#1B2A4D'];
  const glass = '#C4D6EA';

  const body = block([0, 0, -0.16], [5, 2, 0.16], ['#C3CEDB', '#14213D', '#14213D'])
    + `<polygon fill="#D3DCE7" points="${pts([0, 0, 0], [5, 0, 0], [5, 0, 2], [0, 0, 2])}"/>`
    + `<polygon fill="#C9D4E1" points="${pts([0, 0, 0], [0, 2, 0], [0, 2, 2], [0, 0, 2])}"/>`;

  const boxes = BOXES.map((box, n) => {
    const shape = block(box.at, box.size, cardboard);
    return `<a class="box" href="${box.href}" data-n="${n}" style="--n:${n}" aria-label="${box.name}. ${box.note}">`
      + `<g class="lift">${shape}${boxLabel(box)}</g>`
      // An unmoved copy keeps the hover steady while the visible box lifts away.
      + `<g class="hit">${shape.replace(/ fill="[^"]*"/g, '')}</g></a>`;
  }).join('');

  const front = block([5.1, 0, -0.16], [1.1, 2, 1.6], cab)
    + `<polygon fill="${glass}" points="${pts([6.2, 0.18, 1.25], [6.2, 1.82, 1.25], [6.2, 1.82, 0.7], [6.2, 0.18, 0.7])}"/>`
    + `<polygon fill="${glass}" points="${pts([5.45, 2, 1.25], [6.05, 2, 1.25], [6.05, 2, 0.7], [5.45, 2, 0.7])}"/>`
    + `<polygon fill="#E9C08A" points="${pts([6.2, 1.5, 0.25], [6.2, 1.82, 0.25], [6.2, 1.82, 0.08], [6.2, 1.5, 0.08])}"/>`
    + `<polygon fill="#E9C08A" points="${pts([6.2, 0.18, 0.25], [6.2, 0.5, 0.25], [6.2, 0.5, 0.08], [6.2, 0.18, 0.08])}"/>`;

  svg.innerHTML = `<g stroke="#14213D" stroke-width="1.2" stroke-linejoin="round">${body}${boxes}${front}${wheel(0.7)}${wheel(1.5)}${wheel(5.6)}</g>`;

  const resting = note.textContent;
  svg.querySelectorAll('.box').forEach((el) => {
    const { name, note: text } = BOXES[el.dataset.n];
    const show = () => { note.textContent = `${name}: ${text}`; };
    const hide = () => { note.textContent = resting; };
    el.addEventListener('pointerenter', show);
    el.addEventListener('pointerleave', hide);
    el.addEventListener('focus', show);
    el.addEventListener('blur', hide);
  });
}

/* ---------- Route: a delivery run down the page, driven by scrolling ---------- */

function setUpRoute(route, svg) {
  const stops = [...route.querySelectorAll('.stop')];
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let path = [];
  let queued = false;

  function layout() {
    const top = route.getBoundingClientRect().top;
    const width = svg.getBoundingClientRect().width;
    const height = route.offsetHeight;
    const left = width * 0.2, right = width * 0.8;

    const places = stops.map((stop, n) => {
      const heading = stop.querySelector('h3').getBoundingClientRect();
      return { x: n % 2 ? left : right, y: heading.top - top + heading.height / 2 };
    });

    // Between stops the road bends back once, so it reads as a route and not a rule.
    const points = [{ x: width / 2, y: 28 }];
    places.forEach((place, n) => {
      points.push(place);
      const next = places[n + 1];
      if (next) {
        const gap = next.y - place.y;
        points.push({ x: place.x, y: place.y + gap * 0.35 }, { x: next.x, y: place.y + gap * 0.6 });
      }
    });
    points.push({ x: width / 2, y: height - 28 });

    let length = 0;
    path = points.map((p, n) => {
      if (n) length += Math.hypot(p.x - points[n - 1].x, p.y - points[n - 1].y);
      return { ...p, length };
    });

    const d = `M${points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}`;
    svg.innerHTML = `<path class="road" d="${d}"/>`
      + `<path class="driven" d="${d}" stroke-dasharray="${length}" stroke-dashoffset="${length}"/>`
      + places.map((p) => `<circle class="place" cx="${p.x}" cy="${p.y}" r="8" data-y="${p.y}"/>`).join('')
      + '<g class="van" stroke="#14213D" stroke-width="1.5"><rect x="-8" y="-20" width="16" height="22" rx="1" fill="#E9C08A"/><rect x="-7" y="3" width="14" height="9" rx="2" fill="#14213D"/></g>';
    drive();
  }

  function drive() {
    queued = false;
    if (path.length < 2) return;
    const end = path[path.length - 1];
    const target = still.matches ? end.y : innerHeight * 0.55 - route.getBoundingClientRect().top;
    const y = Math.min(Math.max(target, path[0].y), end.y);

    let n = 1;
    while (n < path.length - 1 && path[n].y < y) n += 1;
    const a = path[n - 1], b = path[n];
    const t = b.y === a.y ? 1 : (y - a.y) / (b.y - a.y);
    const x = a.x + (b.x - a.x) * t;
    const angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI - 90;

    svg.querySelector('.driven').style.strokeDashoffset = end.length - (a.length + (b.length - a.length) * t);
    svg.querySelector('.van').setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle.toFixed(1)})`);
    svg.querySelectorAll('.place').forEach((p) => p.classList.toggle('reached', Number(p.dataset.y) <= y));
  }

  addEventListener('scroll', () => {
    if (!queued) { queued = true; requestAnimationFrame(drive); }
  }, { passive: true });
  still.addEventListener('change', drive);
  // Covers window resizes, the web font arriving and images loading.
  new ResizeObserver(layout).observe(route);
}

/* ---------- Edge light on panels and crates ---------- */

function setUpGlow() {
  document.querySelectorAll('.glow').forEach((el) => {
    el.addEventListener('pointermove', (event) => {
      const box = el.getBoundingClientRect();
      el.style.setProperty('--x', `${event.clientX - box.left}px`);
      el.style.setProperty('--y', `${event.clientY - box.top}px`);
    });
  });
}

/* ---------- Real status of the Hugging Face demo ---------- */

async function showDemoStatus(el) {
  try {
    const response = await fetch('https://huggingface.co/api/spaces/ADeadKid/3l-sdvrp-demo/runtime');
    if (!response.ok) return;
    const { stage } = await response.json();
    const text = el.querySelector('.status-text');
    if (stage === 'RUNNING') {
      el.dataset.stage = 'awake';
      text.textContent = 'The demo is running right now.';
    } else if (stage === 'SLEEPING') {
      el.dataset.stage = 'asleep';
      text.textContent = 'The demo is asleep. Opening it takes about a minute.';
    }
  } catch {
    // Offline or blocked: the plain label in the HTML is still true.
  }
}

drawTruck(document.getElementById('truck'), document.getElementById('truck-note'));
setUpRoute(document.getElementById('route'), document.getElementById('route-map'));
setUpGlow();
showDemoStatus(document.getElementById('demo-status'));
