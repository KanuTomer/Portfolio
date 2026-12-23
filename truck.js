/* The yard: containers pack themselves into a 3D truck, which then delivers them down the page. As one
   project scrolls away, the next container lifts off and flies in with the project itself on its side.
   Units: 1 = one box-width. x runs along the truck (cab at +x), y is up, z faces the viewer. */

const INK = '#1A1433';
const YELLOW = '#FFC928';
// Only a fresh visit goes to the project in the address. After a reload or Back, the browser returns to where you were.
const FRESH = !['reload', 'back_forward'].includes(performance.getEntriesByType('navigation')[0]?.type);

// at = [along, up, across] corner inside the 5 x 2 bed, size = [length, height, depth].
// on = the container this one rests on, so the two rise together.
// float = where it hovers before loading, as [right, up] on screen, clear of the headline.
// slim = only a strip of its side shows once loaded, so the name is painted smaller and higher.
const CONTAINERS = [
  { name: 'Neural routing', href: '#neural', color: '#E4007C', at: [0, 0, 0], size: [2.2, 1.3, 1.1], float: [0.75, 3.3], slim: true },
  { name: 'GA loading', href: '#ga', color: '#4CC9FF', dark: true, at: [0, 1.3, 0], size: [1.6, 0.55, 1.1], on: 0, float: [0, 2] },
  { name: 'LogiQuery', href: '#logiquery', color: '#0A4DFF', at: [2.2, 0, 0], size: [1.6, 1.5, 1.1], float: [-0.9, 3.2] },
  { name: 'SnapBot', href: '#snapbot', color: '#00805A', at: [3.8, 0, 0], size: [1.2, 1.1, 1.1], float: [2.15, 3.45] },
  { name: 'Bandwave', href: '#bandwave', color: '#5B21D6', at: [0, 0, 1.1], size: [1.5, 1, 0.9], float: [-1.5, 1.95] },
  { name: 'Tribit Connect', href: '#tribit', color: '#FFFFFF', dark: true, at: [1.5, 0, 1.1], size: [1.1, 0.7, 0.9], float: [1.25, 2.1] },
  { name: 'PresenterAI', href: '#presenter', color: '#FF4B1F', dark: true, at: [2.6, 0, 1.1], size: [1.4, 1, 0.9], float: [2.6, 2.6] },
  { name: 'Lexora', href: '#lexora', color: '#FF9CCB', dark: true, at: [4, 0, 1.1], size: [1, 0.75, 0.9], float: [3.4, 3.3] },
];

/* ---------- Small helpers ---------- */

// Frame-rate independent easing towards a target.
const damp = (from, to, rate, dt) => to + (from - to) * Math.exp(-rate * dt);
const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const ease = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.min(1, Math.max(0, t));

// Containers that fill the screen get a sharper face.
const CLOSE_UP = [0, 2, 4, 6];

function paint(width, height, scale, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  draw(canvas.getContext('2d'), canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
}

/* ---------- Motion ---------- */

const slotOf = ({ at: [x, y, z], size: [w, h, d] }) => [x + w / 2 - 3, y + h / 2, z + d / 2 - 1];
// Screen-right runs diagonally across the ground, because the camera looks from the corner.
// The camera has no perspective, so sliding a container towards it changes nothing on screen;
// each one waits in its own depth lane, which keeps them from ever passing through each other.
const LANE = 2;
const TO_CAMERA = [0.464, 0.433, 0.773];
const hoverOf = ({ float: [right, up] }, lane) => [right * 0.857, up / 0.9, right * -0.514].map((v, i) => v + TO_CAMERA[i] * lane);

// Where container n is at load progress t (0 = hovering, 1 = in its slot).
// It rises, slides across and sinks in overlapping moves, so it never stops on the way,
// but it is level and exactly above its slot before it gets down among the others.
function poseOf(n, t, clock) {
  const box = CONTAINERS[n];
  const from = hoverOf(box, n * LANE), to = slotOf(box);
  const across = smooth(clamp01(t / 0.62));
  const peak = to[1] + (box.on === undefined ? 3.3 : 4.6); // stacked ones pass over the one below
  const high = from[1] + (peak - from[1]) * smooth(clamp01(t / 0.5));
  const free = 1 - across;
  return {
    position: [
      from[0] + (to[0] - from[0]) * across,
      high + (to[1] - high) * smooth(clamp01((t - 0.36) / 0.64)) + free * Math.sin(clock * 1.1 + n * 1.7) * 0.08,
      from[2] + (to[2] - from[2]) * across,
    ],
    rotation: [
      (Math.sin(n * 3) * 0.3 + Math.sin(clock * 0.5 + n) * 0.08) * free,
      (Math.cos(n * 5) * 0.5 + Math.sin(clock * 0.37 + n * 2) * 0.15) * free,
      (Math.cos(n * 2) * 0.24 + Math.cos(clock * 0.43 + n) * 0.07) * free,
    ],
    scale: 1 - 0.3 * free,
  };
}

/* ---------- Containers ---------- */

function containerFace(box, width, height, kind, sharp = 1) {
  return paint(width, height, 160 * sharp, (c, w, h) => {
    c.scale(sharp, sharp);
    w /= sharp;
    h /= sharp;
    c.fillStyle = box.color;
    c.fillRect(0, 0, w, h);

    // Corrugated steel: a shadow and a highlight per rib.
    if (kind !== 'doors') {
      for (let x = 18; x < w - 16; x += 20) {
        c.fillStyle = 'rgba(26,20,51,.13)';
        c.fillRect(x, 14, 6, h - 28);
        c.fillStyle = 'rgba(255,255,255,.16)';
        c.fillRect(x + 6, 14, 4, h - 28);
      }
    } else {
      c.strokeStyle = 'rgba(26,20,51,.55)';
      c.lineWidth = 4;
      c.strokeRect(12, 12, w - 24, h - 24);
      c.beginPath();
      c.moveTo(w / 2, 12);
      c.lineTo(w / 2, h - 12);
      c.stroke();
      c.lineWidth = 5;
      [0.2, 0.38, 0.62, 0.8].forEach((f) => {
        c.beginPath();
        c.moveTo(w * f, 18);
        c.lineTo(w * f, h - 18);
        c.stroke();
        c.fillStyle = INK;
        c.fillRect(w * f - 4, h * 0.58, 18, 6);
      });
    }

    // Corner castings.
    c.fillStyle = INK;
    [[0, 0], [w - 15, 0], [0, h - 13], [w - 15, h - 13]].forEach(([x, y]) => c.fillRect(x, y, 15, 13));

    if (kind === 'label') {
      let size = box.slim ? 34 : 44;
      const font = () => { c.font = `800 ${size}px Archivo, "Segoe UI", sans-serif`; };
      font();
      while (c.measureText(box.name).width > w - 52 && size > 12) { size -= 1; font(); }
      c.fillStyle = box.dark ? INK : '#fff';
      c.fillText(box.name, 26, (box.slim ? 11 : 26) + size * 0.8);
    }
  });
}

function makeContainer(box) {
  const [w, h, d] = box.size;
  const lit = (kind, a, b) => new THREE.MeshLambertMaterial({ map: containerFace(box, a, b, kind) });
  const end = lit('doors', d, h);
  const roof = lit('label', w, d);
  const wall = new THREE.MeshLambertMaterial({ map: containerFace(box, w, h, 'label', CLOSE_UP.includes(CONTAINERS.indexOf(box)) ? 4 : 1) });
  const geometry = new THREE.BoxGeometry(w - 0.03, h - 0.02, d - 0.03);
  const mesh = new THREE.Mesh(geometry, [end, end, roof, roof, wall, wall]);
  mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color: INK })));
  return mesh;
}

/* ---------- Truck ---------- */

function buildTruck() {
  const materials = {};
  const lit = (color) => (materials[color] ||= new THREE.MeshLambertMaterial({ color }));
  const line = new THREE.LineBasicMaterial({ color: INK });

  function put(parent, geometry, material, [x, y, z], edges) {
    const mesh = new THREE.Mesh(geometry, typeof material === 'string' ? lit(material) : material);
    mesh.position.set(x, y, z);
    if (edges) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 25), line));
    parent.add(mesh);
    return mesh;
  }
  const block = (parent, [w, h, d], material, at, edges) => put(parent, new THREE.BoxGeometry(w, h, d), material, at, edges);
  // A side profile (x, y) given thickness across the truck.
  function slab(parent, profile, depth, bevel, color) {
    const shape = new THREE.Shape(profile.map(([x, y]) => new THREE.Vector2(x, y)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 });
    return put(parent, geometry, color, [0, 0, -depth / 2], true);
  }

  const whole = new THREE.Group();
  const body = new THREE.Group(); // everything that rides on the suspension
  whole.add(body);

  // Flatbed
  block(body, [6.1, 0.16, 1.1], INK, [0.2, -0.23, 0]);
  block(body, [5.14, 0.16, 2.12], INK, [-0.48, -0.09, 0]);
  block(body, [0.08, 1.2, 2.1], INK, [2.12, 0.55, 0]);

  // Cab: slanted windscreen, bevelled edges, roof fairing
  slab(body, [[2.34, -0.3], [3.56, -0.3], [3.56, 0.5], [3.32, 1.5], [3.2, 1.6], [2.34, 1.6]], 1.9, 0.04, '#FFFFFF');
  slab(body, [[2.36, 1.63], [3.12, 1.63], [2.55, 2.05], [2.36, 2.05]], 1.55, 0.03, '#E4007C');
  block(body, [0.03, 0.8, 1.68], INK, [3.49, 1.01, 0]).rotation.z = 0.236;
  [1, -1].forEach((side) => {
    block(body, [0.66, 0.52, 0.02], INK, [2.86, 1.06, side * 0.995]);
    block(body, [0.04, 0.17, 0.32], YELLOW, [3.61, 0.02, side * 0.72], true);
  });
  block(body, [0.2, 0.2, 2.06], INK, [3.58, -0.33, 0]);

  // Wheels stay on the ground while the body moves
  const wheels = [];
  [-2.35, -1.62, 2.98].forEach((x) => [0.86, -0.86].forEach((z) => {
    const out = Math.sign(z);
    const arch = put(body, new THREE.CylinderGeometry(0.37, 0.37, 0.02, 32), INK, [x, -0.42, out * 1.0]);
    arch.rotation.x = Math.PI / 2;
    arch.visible = x > 2;

    const wheel = new THREE.Group();
    wheel.position.set(x, -0.44, z);
    const disc = (radius, thick, color, offset) => {
      put(wheel, new THREE.CylinderGeometry(radius, radius, thick, 32), color, [0, 0, out * offset]).rotation.x = Math.PI / 2;
    };
    disc(0.3, 0.3, '#2B2450', 0.01);
    disc(0.15, 0.3, '#FFFFFF', 0.03);
    whole.add(wheel);
    wheels.push(wheel);
  }));

  // Ground: a soft shadow and lane markings that slide past
  const shadow = put(whole, new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.14, depthWrite: false }), [0.25, -0.745, 0.1]);
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(3.9, 1.55, 1);
  const lane = [];
  for (let n = 0; n < 6; n += 1) lane.push(block(whole, [0.8, 0.01, 0.1], new THREE.MeshBasicMaterial({ color: '#fff' }), [0, -0.745, 2.0]));

  return { whole, body, wheels, lane };
}

/* ---------- Scene ---------- */

function startYard({ canvas, button, links }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  const FULL = Math.min(devicePixelRatio || 1, 2); // pixels drawn per CSS pixel
  let density = FULL;
  renderer.setPixelRatio(density);

  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight('#fff', 0.64));
  const sun = new THREE.DirectionalLight('#fff', 0.52);
  sun.position.set(4, 9, 7);
  scene.add(sun);
  const camera = new THREE.OrthographicCamera(-5, 5, 3, -3, 0.1, 80);
  camera.position.set(9, 8.4, 15);
  camera.lookAt(0, 0, 0);

  const { whole, body, wheels, lane } = buildTruck();
  scene.add(whole);

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const boxes = CONTAINERS.map((box, n) => {
    const mesh = makeContainer(box);
    mesh.userData = { n, t: still ? 1 : 0, raise: 0, flight: false };
    body.add(mesh);
    return mesh;
  });
  // Invisible stand-ins to point at. They stay in the slot while the box itself lifts, or it would slip out from
  // under the cursor, drop, be picked again and so on. A lifted one also covers where it has lifted to.
  const RAISE = 0.6;
  const targets = CONTAINERS.map(({ size }, n) => {
    const target = new THREE.Mesh(new THREE.BoxGeometry(...size));
    target.visible = false;
    target.userData = { n };
    body.add(target);
    return target;
  });

  // The truck can be turned by dragging the truck, not the empty yard around it: people select text there.
  const reach = new THREE.Mesh(new THREE.BoxGeometry(6.7, 3.1, 2.5));
  reach.position.set(0.3, 0.75, 0);
  reach.visible = false;
  whole.add(reach);

  /* Layout is measured only when it changes, never inside the frame loop. */
  let width = 0, height = 0, rect = null;
  const heroBox = document.getElementById('hero'), space = heroBox.querySelector('.yard-space');
  // Each stop gets its containers. One alone carries the whole section; several each carry their own card.
  const hauls = [...document.querySelectorAll('.stop')].map((el) => {
    const section = el.querySelector('section'), boxes = el.dataset.boxes.split(',').map(Number), alone = boxes.length === 1;
    const items = boxes.map((n) => ({ n, el: alone ? section : section.querySelector(CONTAINERS[n].href) }));
    const others = alone ? [] : [section.querySelector('h2'), ...section.querySelectorAll('.crate')].filter((x) => !items.some((item) => item.el === x));
    return { el, section, anchor: el.querySelector('.anchor'), boxes, alone, items, others, pinned: 0, lift: 0, down: 0, land: 0, free: 0, at: 0, play: 1, by: 0, dressed: '' }; // at: how far its container has got, 0 to 1. play: the same, when it was opened from a link
  });
  const end = { el: document.querySelector('.contact'), top: 0 };
  let drawn = 0, onRoad = 0, atEnd = 0; // 0 to 1: how far the camera has moved to those views
  const views = {}; // how the camera frames the truck: in the hero, on the road and at the end
  function resize() {
    const before = [width, height];
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    const stacked = matchMedia('(max-width: 760px), (max-width: 860px) and (orientation: portrait)').matches, bar = innerHeight - height;
    const tablet = width > 600; // more air above the truck, so its containers don't fly in over the text
    const narrow = width < 900; // beside the text, a smaller truck keeps clear of it
    const measure = (el) => { const box = el.getBoundingClientRect(); return { top: box.top + scrollY, height: box.height }; };
    // share: how much of the width the truck takes. cx and cy: where it stands in the space it is given.
    const view = (share, room, cx, cy, top, space) => ({ across: Math.max(7.4 / share, room * (width / space)), cx, cy: (top + cy * space) / height });
    const hero = measure(stacked ? space : heroBox);
    views.hero = stacked ? view(0.94, tablet ? 8.2 : 6.4, 0.5, tablet ? 0.8 : 0.73, hero.top - bar, hero.height) : view(narrow ? 0.52 : 0.58, 6.2, narrow ? 0.705 : 0.68, 0.68, hero.top - bar, hero.height);
    views.road = view(stacked ? 0.94 : 0.56, 7.2, 0.48, 0.68, 0, height);
    views.end = view(stacked ? 0.8 : 0.4, stacked ? 9 : 8.6, stacked ? 0.5 : 0.76, 0.78, 0, height);
    hauls.forEach((haul) => {
      // Scroll positions. lift: its container leaves the truck. down: it has landed on the section, which is still on its
      // way up the screen like the rest of the page. pinned: the section docks under the top bar. free: it moves on.
      // land: where links go, between those two.
      const box = measure(haul.el), pinned = box.top - bar, free = pinned + box.height - haul.section.offsetHeight;
      Object.assign(haul, { pinned, free, land: pinned + haul.anchor.offsetTop, lift: pinned - height * (haul === hauls[0] ? 0.64 : 0.86), down: pinned - Math.max(70, height * 0.12) });
      haul.items.forEach((item) => {
        item.spot = haul.alone ? { x: 0, y: 0, w: width, h: height } : { x: item.el.offsetLeft, y: item.el.offsetTop, w: item.el.offsetWidth, h: item.el.offsetHeight };
      });
    });
    end.top = measure(end.el).top;
    if (width !== before[0] || height !== before[1] || renderer.getPixelRatio() !== drawn) { drawn = renderer.getPixelRatio(); renderer.setSize(width, height, false); }
    aim();
  }
  function aim() {
    const mix = (a, b, t) => ({ across: a.across + (b.across - a.across) * t, cx: a.cx + (b.cx - a.cx) * t, cy: a.cy + (b.cy - a.cy) * t });
    const { across, cx, cy } = mix(mix(views.hero, views.road, onRoad), views.end, atEnd), down = across * (height / width);
    Object.assign(camera, { left: -across * cx, right: across * (1 - cx), top: down * cy, bottom: -down * (1 - cy) });
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  new ResizeObserver(resize).observe(document.body); // the page grows as its apps load
  resize();

  /* Pointer: move to lean, drag to turn, click a container to go to its project. */
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let lean = 0, dragged = 0, pressed = null, probe = false, hot = -1, loaded = true;
  let next = -1, waited = 0; // the box the cursor has moved to, and for how long

  const isUp = (n) => hot >= 0 && (hot === n || CONTAINERS[n].on === hot);
  function setHot(n) {
    hot = next = n;
    canvas.classList.toggle('on-box', n >= 0);
  }
  canvas.addEventListener('pointerenter', () => { rect = canvas.getBoundingClientRect(); });
  addEventListener('scroll', () => { rect = null; }, { passive: true });
  function place(event) {
    rect ||= canvas.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / width) * 2 - 1, 1 - ((event.clientY - rect.top) / height) * 2);
    probe = true;
  }
  // The truck leans towards the cursor wherever it is on the page, so crossing a link or a button doesn't swing it back.
  addEventListener('pointermove', (event) => { if (event.pointerType === 'mouse') lean = (event.clientX / width * 2 - 1) * 0.28; }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { lean = 0; });
  canvas.addEventListener('pointermove', (event) => {
    place(event);
    if (pressed) {
      dragged += (event.clientX - pressed.x) * 0.008;
      pressed.moved += Math.abs(event.clientX - pressed.x);
      pressed.x = event.clientX;
      if (pressed.moved > 6) canvas.classList.add('dragging');
    }
  });
  canvas.addEventListener('pointerdown', (event) => {
    place(event);
    if (event.button || (pick() < 0 && !onTruck())) return;
    pressed = { x: event.clientX, moved: 0 };
    if (event.pointerType === 'mouse') canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('mousedown', (event) => { if (pressed) event.preventDefault(); }); // turning the truck selects nothing
  const release = () => { pressed = null; canvas.classList.remove('dragging'); };
  canvas.addEventListener('pointerup', (event) => {
    const tapped = pressed && pressed.moved <= 6;
    release();
    if (!tapped) return;
    place(event);
    const n = pick();
    if (n < 0) return;
    history.pushState(null, '', CONTAINERS[n].href);
    visit(CONTAINERS[n].href);
  });
  canvas.addEventListener('pointercancel', release);
  // Opens a project straight away: the page jumps there, and only that project's container flies in.
  const curtain = document.createElement('div'); // the yard's yellow, over the page for a moment
  curtain.className = 'curtain';
  canvas.after(curtain);
  function visit(href) {
    const to = document.querySelector(href), haul = hauls.find(({ anchor, section }) => anchor === to || section.contains(to));
    const jump = (top) => {
      stopWheel();
      scrollTo({ top, behavior: 'instant' });
      if (!still) curtain.animate({ opacity: [1, 0] }, { duration: 280, easing: 'ease-out' });
    };
    if (!haul) jump(to === end.el ? document.documentElement.scrollHeight : 0);
    else if (to !== haul.anchor && to.offsetTop + to.offsetHeight > height) jump(haul.free + to.offsetTop - 20); // a card further down
    else if (scrollY > haul.down && scrollY < haul.free + haul.section.offsetHeight - innerHeight * 0.6) scrollTo({ top: haul.land, behavior: still ? 'instant' : 'smooth' }); // already here
    else { jump(haul.land); if (!still) haul.play = 0; }
    wake();
    // The keyboard carries on from here too.
    const place = haul && to === haul.anchor ? haul.anchor : to;
    if (!place.matches('a, button')) place.tabIndex = -1;
    place.focus({ preventScroll: true, focusVisible: false });
  }
  // Pointing at a project in the top bar lifts its container on the big truck too.
  CONTAINERS.forEach(({ href }, n) => {
    const link = document.querySelector(`.road a[href="${href}"]`);
    link?.addEventListener('pointerenter', () => setHot(n));
    link?.addEventListener('pointerleave', () => setHot(-1));
  });
  document.querySelectorAll('.road-bar a[href^="#"], .skip').forEach((link) => link.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return; // opening another tab
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, '', link.hash);
    visit(link.hash);
  }));
  // Reached with the keyboard while its container is still on the way: go to it, after the browser's own scrolling.
  let clicked = -1000;
  addEventListener('pointerdown', (event) => { clicked = event.timeStamp; }, true);
  hauls.forEach((haul) => haul.section.addEventListener('focusin', (event) => {
    if (event.timeStamp - clicked > 500 && event.target.matches(':focus-visible')) setTimeout(() => { if (scrollY < haul.land) scrollTo({ top: haul.land, behavior: 'instant' }); }, 60);
  }));
  // The same containers for the keyboard: focusing a link lifts its container.
  CONTAINERS.forEach((box, n) => {
    const link = document.createElement('a');
    link.href = box.href;
    link.textContent = box.name;
    link.addEventListener('focus', () => setHot(n));
    link.addEventListener('blur', () => setHot(-1));
    link.addEventListener('click', (event) => { event.preventDefault(); history.pushState(null, '', box.href); visit(box.href); });
    links.append(link);
  });

  canvas.addEventListener('pointerleave', () => { probe = false; next = -1; waited = 0; });
  function pick() {
    ray.setFromCamera(pointer, camera);
    const aboard = targets.filter((target) => !boxes[target.userData.n].userData.flight);
    if (hot >= 0 && aboard.includes(targets[hot]) && ray.intersectObject(targets[hot]).length) return hot; // it keeps the cursor until the cursor leaves it
    const hit = ray.intersectObjects(aboard)[0];
    return hit ? hit.object.userData.n : -1;
  }

  function onTruck() {
    ray.setFromCamera(pointer, camera);
    return ray.intersectObject(reach).length > 0;
  }

  let clock = 0, began = 0.5;
  button.addEventListener('click', () => {
    loaded = !loaded;
    began = clock;
    button.textContent = loaded ? 'Unload the truck' : 'Load the truck';
  });

  /* ---------- Deliveries: the scroll position alone says where every container is ----------
     The page scrolls like any other. While a project comes up from the bottom of the window, its container flies from the
     truck to wherever the project is at that moment, so stopping, turning back or rushing past always looks right.
     Only a project opened from a link flies in by the clock, because the page jumps there. */

  const LIFT = 1;
  const FLIGHT = 0.8; // seconds, for a project opened from a link
  const foot = document.querySelector('.hero-foot');
  let travelled = 0;
  const goalOf = ({ lift, down, pinned, play }) => (still ? Number(scrollY >= pinned - height) : Math.min(play, clamp01((scrollY - lift) / (down - lift))));
  function travel(dt) {
    hauls.forEach((haul) => {
      haul.play = Math.min(1, haul.play + dt / FLIGHT);
      haul.at = goalOf(haul);
    });
    const { lift, down } = hauls[0], from = Math.max(0, lift - height * 0.12);
    onRoad = ease(clamp01((scrollY - from) / (lift + (down - lift) * 0.4 - from)));
    foot.style.opacity = 1 - onRoad;
    foot.style.visibility = onRoad === 1 ? 'hidden' : '';
    atEnd = Number(hauls[hauls.length - 1].at >= 1);
    aim();
  }
  travel(0);
  // Is any of the yard to be seen, or is anything not where it belongs yet?
  const exposed = () => scrollY > end.top - innerHeight || hauls.some((haul, i) => {
    const seen = i ? hauls[i - 1].free + hauls[i - 1].section.offsetHeight - height - 60 : 0; // the one before starts to uncover it
    return (scrollY >= seen && scrollY < haul.pinned + 80) || haul.at !== goalOf(haul) || haul.play < 1;
  });
  // How far below the top bar a section is right now. Its container heads there.
  const topOf = ({ pinned, free }) => (scrollY < pinned ? pinned - scrollY : Math.min(0, free - scrollY));
  // Under the top bar a section slows down to a stop and later sets off again just as gently. On a touch screen the page
  // moves before this could, so there it simply docks.
  const SOFT = matchMedia('(pointer: fine)').matches && !still ? 50 : 0;
  const bend = (off) => Math.max(0, SOFT - Math.abs(off)) ** 2 / (4 * SOFT || 1);
  function dock(haul) {
    const by = bend(haul.pinned - scrollY) - bend(haul.free - scrollY);
    if (by !== haul.by) { haul.by = by; haul.section.style.translate = by ? `0 ${by.toFixed(2)}px` : ''; }
  }
  const flightOf = (n) => {
    const haul = hauls.find(({ boxes: own }) => own.includes(n)), order = haul.boxes.indexOf(n);
    return { haul, order, at: clamp01((haul.at - order * 0.05) / (1 - (haul.boxes.length - 1) * 0.05)) };
  };
  const stand = new THREE.Object3D(), goal = new THREE.Vector3(), side = new THREE.Vector3(), above = new THREE.Vector3(), ahead = new THREE.Vector3();
  body.add(stand);
  camera.updateMatrixWorld();
  camera.matrixWorld.extractBasis(side, above, ahead); // ahead points from the scene to the viewer

  // Moves a container from the truck to the place its section or card has on the page, right in front of the viewer.
  function fly(mesh, { haul, order, at }) {
    const { size: [w, h, d] } = CONTAINERS[mesh.userData.n], item = haul.items[order], { spot } = item;
    const push = topOf(haul), wide = camera.right - camera.left, tall = camera.top - camera.bottom;
    const lift = ease(clamp01(at / 0.36)), near = ease(clamp01((at - 0.32) / 0.68));
    const across = spot.w / width * wide / (w - 0.03), down = spot.h / height * tall / (h - 0.02), deep = Math.min(across, down);
    stand.position.copy(mesh.position);
    stand.rotation.copy(mesh.rotation);
    stand.updateWorldMatrix(true, false);
    stand.getWorldPosition(mesh.position);
    stand.getWorldQuaternion(mesh.quaternion);
    mesh.position.y += lift * LIFT;
    goal.copy(camera.position)
      .addScaledVector(side, camera.left + (spot.x + spot.w / 2) / width * wide)
      .addScaledVector(above, camera.top - (spot.y + push + spot.h / 2) / height * tall)
      .addScaledVector(ahead, -(d * deep / 2 + 1 + order * 2.5));
    mesh.position.lerp(goal, near);
    mesh.quaternion.slerp(camera.quaternion, near);
    const s = mesh.scale.x;
    mesh.scale.set(s * (across / s) ** near, s * (down / s) ** near, s * (deep / s) ** near);
    item.near = near;
    mesh.updateMatrixWorld();
    // Where three corners of its side are on the screen: enough to lay the page's own section on it.
    const corner = (cx, cy) => {
      goal.set(cx * (w - 0.03) / 2, cy * (h - 0.02) / 2, (d - 0.03) / 2).applyMatrix4(mesh.matrixWorld).project(camera);
      return [(goal.x + 1) / 2 * width, (1 - goal.y) / 2 * height];
    };
    item.face = [corner(-1, 1), corner(1, 1), corner(-1, -1)];
  }

  // Lays a section, or the last four cards, on the sides of their containers.
  function dress(haul) {
    const { section, items, others, alone, at } = haul;
    const state = at >= 1 || still ? 'there' : at <= 0 ? 'away' : 'flying';
    if (state === haul.dressed && state !== 'flying') return;
    haul.dressed = state;
    const wear = (el, style) => Object.assign(el.style, { opacity: '', transform: '', transformOrigin: '', transition: '', clipPath: '', willChange: '', ...style });
    section.style.pointerEvents = state === 'there' ? '' : 'none';
    if (state !== 'flying') {
      const away = state === 'away' ? { opacity: 0 } : {};
      if (alone) wear(section, away); else { section.style.background = state === 'away' ? 'none' : ''; section.style.boxShadow = state === 'away' ? 'none' : ''; [...items.map(({ el }) => el), ...others].forEach((el) => wear(el, away)); }
      return;
    }
    const drift = topOf(haul);
    items.forEach(({ el, spot, near = 0, face: [a, b, c] = [[0, 0], [0, 0], [0, 0]] }) => {
      const across = [(b[0] - a[0]) / spot.w, (b[1] - a[1]) / spot.w], down = [(c[0] - a[0]) / spot.h, (c[1] - a[1]) / spot.h];
      wear(el, {
        opacity: Math.max(0.01, ease(clamp01((near - 0.06) / 0.3))), // never quite 0, so the browser has it drawn before it shows
        transform: `matrix(${[...across, ...down, a[0] - spot.x, a[1] - spot.y - drift].map((v) => v.toFixed(5)).join()})`,
        transformOrigin: '0 0', transition: 'none', willChange: 'transform',
        clipPath: alone ? `inset(0 0 calc(100% - ${spot.h}px) 0)` : '',
      });
    });
    if (alone) return;
    // Behind the cards, the yard turns into the section.
    const dusk = ease(clamp01((at - 0.7) / 0.26));
    section.style.background = `rgb(26 20 51 / ${dusk})`;
    section.style.boxShadow = 'none';
    others.forEach((el) => wear(el, { opacity: dusk ** 2, transition: 'none' }));
  }

  const spring = { y: 0, v: 0 };
  let yaw = -0.05, speed = 0, returning = false;

  function update(dt) {
    clock += dt;
    travel(dt);
    if (probe && !pressed) {
      const n = pick();
      if (n !== next) { next = n; waited = 0; }
      canvas.classList.toggle('on-truck', onTruck());
      probe = false;
    }
    // Crossing a box on the way to another one doesn't lift it.
    waited += dt;
    if (next !== hot && waited > 0.07) setHot(next);

    const facing = dragged + lean + (still ? 0 : Math.sin(clock * 0.45) * 0.07);
    yaw = returning ? facing : damp(yaw, facing, 5, dt); // out of sight it doesn't turn, so it catches up at once
    returning = false;
    whole.rotation.y = yaw;

    let allIn = true;
    boxes.forEach((mesh) => {
      const s = mesh.userData;
      const turn = loaded ? s.n : boxes.length - 1 - s.n;
      if (clock - began > turn * 0.17) {
        const before = s.t;
        s.t = still ? Number(loaded) : clamp01(s.t + (loaded ? dt : -dt) / 1.7);
        if (before < 0.93 && s.t >= 0.93) spring.v -= 0.22; // the truck feels each one land
      }
      if (s.t < 1) allIn = false;

      const raised = s.t === 1 && isUp(s.n);
      s.raise = damp(s.raise, raised ? RAISE : 0, 8, dt);
      const { position, rotation, scale } = poseOf(s.n, s.t, clock), flight = flightOf(s.n);
      // When the container below leaves, the one on top is held up and then set down in its place.
      const under = CONTAINERS[s.n].on === undefined ? 0 : flightOf(CONTAINERS[s.n].on).at;
      if (under && s.t === 1) position[1] += 1.45 * ease(clamp01(under / 0.36)) - (1.45 + CONTAINERS[s.n].at[1]) * ease(clamp01((under - 0.45) / 0.3));
      if (Boolean(flight.at) !== s.flight) {
        s.flight = Boolean(flight.at);
        (s.flight ? scene : body).add(mesh);
        spring.v += s.flight ? 0.3 : -0.2; // the truck feels it go
      }
      mesh.visible = flight.haul.at < 1;
      mesh.position.set(position[0], position[1] + s.raise, position[2]);
      mesh.rotation.set(...rotation);
      mesh.scale.setScalar(scale);
      const target = targets[s.n], { size } = CONTAINERS[s.n], extra = raised ? RAISE : 0;
      target.position.set(position[0], position[1] + extra / 2, position[2]);
      target.rotation.copy(mesh.rotation);
      target.scale.set(scale, scale * (1 + extra / size[1]), scale);
      if (s.flight && mesh.visible) fly(mesh, flight);
    });
    hauls.forEach(dress);

    // Suspension, in small fixed steps so it is stable at any frame rate.
    for (let left = dt; left > 0; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240);
      spring.v += (-130 * spring.y - 11 * spring.v) * h;
      spring.y += spring.v * h;
    }
    body.position.y = spring.y;
    body.rotation.z = spring.y * 0.18;

    // Drive off once everything is on board.
    speed = damp(speed, allIn && !still ? 2.1 : 0, 1.6, dt);
    travelled += speed * dt;
    wheels.forEach((wheel) => { wheel.rotation.z = -travelled / 0.3; });
    const gap = 1.5, span = lane.length * gap;
    lane.forEach((dash, n) => {
      const x = ((((n * gap - travelled) % span) + span) % span) - span / 2;
      dash.position.x = x;
      dash.scale.x = Math.max(0.001, smooth(clamp01((span / 2 - Math.abs(x)) / 2)));
      dash.visible = dash.scale.x > 0.05;
    });
  }

  /* Upload every texture and shader before the first visible frame, so nothing hitches mid-flight. */
  update(0);
  renderer.compile(scene, camera);
  boxes.forEach((mesh) => mesh.material.forEach((m) => renderer.initTexture(m.map)));
  renderer.render(scene, camera);

  /* Draw fewer pixels if this device can't keep up. A slow frame rate can also be a limit set by the browser
     to save power, which fewer pixels can't help, so each cut has to earn its place or it is undone for good. */
  let average = 16, since = 0, cut = null, settled = false;
  function setDensity(value) {
    density = value;
    since = 0;
    renderer.setPixelRatio(density);
    resize();
  }
  function tune(ms) {
    if (!ms || ms > 200) return;
    average += (ms - average) * 0.08;
    since += 1;
    if (settled || since < 45) return;
    if (cut) {
      const helped = average < cut.average * 0.85;
      settled = !helped;
      if (!helped) setDensity(FULL);
      cut = null;
    } else if (average > 24 && density > 1) {
      cut = { average };
      setDensity(Math.max(1, density * 0.7));
    } else if (density < FULL && average < 13 && since > 900) {
      setDensity(FULL); // fast again for a while: whatever slowed it has passed
    }
  }

  /* ---------- The wheel ----------
     A notched wheel moves a page in steps, and the containers would fly in steps with it. This blends the steps into one
     movement of the same length. It never adds any scrolling of its own, and trackpads, touch and keys are left alone. */

  const PULL = 17; // how quickly the page closes in on where the wheel has sent it
  let goalY = 0, pageY = 0, pace = 0, gliding = false, fine = -1000;
  function stopWheel() { gliding = false; pace = 0; }
  // A spring without bounce. It keeps its speed when the goal moves on, so turn after turn blends together.
  function glide(dt) {
    if (Math.abs(scrollY - pageY) > 3) { stopWheel(); return; } // something else has scrolled the page: let it
    const off = pageY - goalY, push = pace + PULL * off, fade = Math.exp(-PULL * dt);
    pageY = goalY + (off + push * dt) * fade;
    pace = (pace - PULL * push * dt) * fade;
    const there = Math.abs(pageY - goalY) < 0.5 && Math.abs(pace) < 12;
    if (there) pageY = goalY;
    scrollTo({ top: pageY, behavior: 'instant' });
    if (there) stopWheel();
  }
  // Is the pointer over something that can still scroll this way by itself?
  function scrollsInside(target, toEnd) {
    for (let el = target; el && el.nodeType === 1 && el !== document.documentElement; el = el.parentElement) {
      const room = el.scrollHeight - el.clientHeight;
      if (room < 2 || (toEnd ? el.scrollTop > room - 2 : el.scrollTop < 1)) continue;
      const root = el === el.ownerDocument.documentElement, { overflowY } = el.ownerDocument.defaultView.getComputedStyle(el);
      if (/auto|scroll/.test(overflowY) || (root && overflowY !== 'hidden')) return true;
    }
    return false;
  }
  function onWheel(event) {
    const { deltaMode } = event, notched = deltaMode === 1 || Math.abs(event.wheelDeltaY) % 120 === 0;
    let turn = event.deltaY * (deltaMode === 1 ? 33 : 1);
    if (!turn || deltaMode === 2 || event.ctrlKey || event.shiftKey || event.defaultPrevented || !event.cancelable) return;
    // A trackpad starts with small steps and keeps them coming. It is smooth already. One of its steps can happen to be
    // as long as a notch, so for a moment after a small one they all count as the trackpad's.
    const now = performance.now();
    if (now - fine < 200 || (!notched && Math.abs(turn) < 40)) { if (!notched) fine = now; stopWheel(); return; }
    if (scrollsInside(event.target, turn > 0)) return;
    event.preventDefault();
    // On a scaled display a turn of the wheel arrives as less than the usual 100 pixels, and the page would seem slow.
    turn = Math.sign(turn) * Math.max(Math.abs(turn), Math.min(100, Math.abs(turn) * devicePixelRatio));
    if (!gliding) { pageY = goalY = scrollY; pace = 0; gliding = true; }
    goalY = Math.max(0, Math.min(document.documentElement.scrollHeight - innerHeight, goalY + turn));
    wake();
  }
  if (!still) {
    addEventListener('wheel', onWheel, { passive: false });
    ['keydown', 'pointerdown', 'touchstart'].forEach((type) => addEventListener(type, stopWheel, { passive: true, capture: true }));
    // The apps from this site pass their wheel on. LogiQuery is another site, so the browser handles it there.
    document.querySelectorAll('iframe').forEach((app) => {
      const listen = () => { try { app.contentWindow.addEventListener('wheel', onWheel, { passive: false }); } catch { /* another site */ } };
      app.addEventListener('load', listen);
      listen();
    });
  }

  let running = false, last = 0;
  function frame(now) {
    if (document.hidden) { running = false; stopWheel(); return; }
    const ms = now - last;
    last = now;
    // The page first, then the containers, so both are drawn for the same position.
    if (gliding) glide(Math.min(ms / 1000, 1 / 20) || 1 / 120);
    hauls.forEach(dock);
    const shown = exposed();
    if (shown) {
      tune(ms);
      update(Math.min(ms / 1000, 1 / 20));
      renderer.render(scene, camera);
    }
    running = shown || gliding; // the yard is only drawn while some of it is on screen
    if (running) requestAnimationFrame(frame);
  }
  function wake() {
    if (!running) hauls.forEach(dock);
    if (running || document.hidden || !(gliding || exposed())) return;
    running = true;
    returning = clock > 3;
    requestAnimationFrame((now) => { last = now; frame(now); });
  }
  addEventListener('scroll', wake, { passive: true });
  addEventListener('resize', wake);
  document.addEventListener('visibilitychange', wake);
  if (FRESH && hauls.some(({ items, alone }) => !alone && items.some(({ el }) => `#${el.id}` === location.hash))) visit(location.hash);
  document.documentElement.classList.add('yard-open');
  wake();
}

(function () {
  const start = () => {
    try {
      startYard({
        canvas: document.getElementById('yard'),
        button: document.getElementById('yard-toggle'),
        links: document.getElementById('yard-links'),
      });
    } catch (error) {
      // No WebGL or no library: the project links in the top bar still work.
      console.warn('3D truck unavailable:', error.message);
      document.documentElement.classList.add('no-3d');
    }
  };
  // Labels are painted into textures, so wait for the font, but never for long.
  const font = document.fonts.load('800 44px Archivo').catch(() => {});
  Promise.race([font, new Promise((done) => setTimeout(done, 2500))]).then(start);
})();
