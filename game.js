/* Plan the deliveries yourself, then see what the trained network does with the same map (routing.js). */

function routingGame() {
  const app = document.getElementById('game-app');
  const find = (name) => app.querySelector(`[data-part="${name}"]`);
  const status = find('status'), score = find('score'), tabs = find('tabs'), svg = find('map'), info = find('load'), guide = find('guide');
  const buttons = Object.fromEntries(['undo', 'home', 'solve', 'new', 'help', 'begin', 'watch'].map((name) => [name, find(name)]));
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const COLOURS = ['#E4007C', '#0A4DFF', '#00805A', '#5B21D6', '#FF4B1F', '#4CC9FF', '#FF9CCB', '#1A1433', '#B8F03C', '#FFFFFF'];
  const NETWORK = app.dataset.network;
  const colour = (i) => COLOURS[i % COLOURS.length];
  const km = (units) => `${Math.round(units / 10).toLocaleString('en')} km`; // the map is 100 km across
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  let problem, plan, history, view, answer, mine, chosen, picked = false, solving = 0, turns = 0, hovered = 0, note = '', full = false;

  /* ---------- The map ---------- */

  const make = (tag, attributes, parent) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attributes).forEach(([k, v]) => el.setAttribute(k, v));
    parent?.append(el);
    return el;
  };
  const layers = Object.fromEntries(['tries', 'lines', 'preview', 'sites', 'fleet', 'tip'].map((name) => [name, make('g', { class: name }, svg)]));
  let dots = [];

  function drawSites() {
    layers.sites.replaceChildren();
    dots = problem.sites.map((site, c) => {
      const g = make('g', { class: c ? 'customer' : 'depot', transform: `translate(${site.x} ${site.y})` }, layers.sites);
      if (!c) {
        make('path', { d: 'M-36 34V-10L0 -38L36 -10V34Z' }, g);
        make('path', { d: 'M-18 34V4H18V34', class: 'door' }, g);
        make('rect', { x: -50, y: 40, width: 100, height: 38, rx: 6, class: 'plate' }, g);
        make('text', { y: 69 }, g).textContent = 'Depot';
        return { g };
      }
      Object.entries({ role: 'button', tabindex: 0 }).forEach(([k, v]) => g.setAttribute(k, v));
      make('circle', { r: 44, class: 'reach' }, g);
      make('circle', { r: 31, class: 'disc' }, g);
      const ring = make('circle', { r: 31, class: 'ring', pathLength: 100, transform: 'rotate(-90)' }, g);
      const text = make('text', { dy: '.36em' }, g);
      g.addEventListener('click', () => { if (!dragged) press(c); });
      g.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); press(c); }
        const by = { ArrowLeft: [-25, 0], ArrowRight: [25, 0], ArrowUp: [0, -25], ArrowDown: [0, 25] }[event.key];
        if (by && view !== 'plan') { event.preventDefault(); moveSite(c, problem.sites[c].x + by[0], problem.sites[c].y + by[1]); }
      });
      g.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') preview(c); });
      g.addEventListener('pointerleave', () => preview(0));
      g.addEventListener('focus', () => preview(c));
      g.addEventListener('blur', () => preview(0));
      return { g, ring, text };
    });
  }
  const routes = () => (view === 'network' ? answer?.routes || [] : view === 'mine' ? mine.routes : plan.trucks);
  const points = (route, back = true) => [0, ...route.map((s) => s.c), ...(back ? [0] : [])].map((c) => problem.sites[c]);

  function drawLines() {
    const all = routes(), open = view === 'plan' && plan.count ? all.length - 1 : -1;
    svg.setAttribute('aria-hidden', !guide.hidden); // behind the guide, the customers are out of reach
    layers.lines.replaceChildren();
    all.forEach((route, i) => {
      const d = `M${points(route, i !== open).map((p) => `${p.x} ${p.y}`).join('L')}`;
      const g = make('g', { class: `route${chosen === i ? ' chosen' : ''}${picked && chosen >= 0 && chosen !== i ? ' faint' : ''}`, style: `--c:${colour(i)}` }, layers.lines);
      make('path', { d, class: 'under' }, g);
      make('path', { d, class: 'over' }, g);
      if (view !== 'plan') g.addEventListener('click', () => choose(i));
    });
    // The chosen truck's customers take the colour of their boxes.
    const own = new Map((all[chosen] || []).map((s, i) => [s.c, colour(i)]));
    dots.forEach((dot, c) => {
      if (!c) return;
      dot.g.setAttribute('tabindex', guide.hidden ? 0 : -1);
      dot.g.style.setProperty('--s', own.get(c) || 'var(--ink)');
      dot.g.style.setProperty('--t', ['#4CC9FF', '#FF9CCB', '#B8F03C', '#FFFFFF'].includes(own.get(c)) ? 'var(--ink)' : '#fff');
      const total = problem.own[c].length, waiting = view === 'plan' ? plan.left[c].length : total, planning = view === 'plan';
      dot.g.classList.toggle('done', planning && !waiting);
      dot.g.classList.toggle('blocked', planning && waiting > 0 && !Routing.canVisit(plan, c));
      dot.g.classList.toggle('movable', !planning);
      dot.ring.style.strokeDasharray = `${waiting / total * 100} 100`;
      dot.text.textContent = waiting || '✓';
      dot.g.setAttribute('aria-label', planning ? `Customer ${c}: ${waiting ? `${boxes(waiting)} waiting` : 'everything delivered'}` : `Customer ${c}. Arrow keys move it`);
    });
  }
  const boxes = (n) => `${n} ${n === 1 ? 'box' : 'boxes'}`;

  // Pointing at a customer says, right next to it, what would happen there.
  function preview(c) {
    hovered = c;
    layers.preview.replaceChildren();
    layers.tip.replaceChildren();
    if (view !== 'plan' || !c || !plan.left[c].length) return;
    if (!Routing.canVisit(plan, c)) { tip(c, 'The rest needs a new truck'); return; }
    const from = problem.sites[plan.at], to = problem.sites[c], waiting = plan.left[c].length;
    const fit = plan.count ? Routing.part(plan, c).length : waiting;
    const start = fit ? from : problem.sites[0];
    make('path', { d: `M${start.x} ${start.y}L${to.x} ${to.y}` }, layers.preview);
    tip(c, fit === waiting ? `All ${boxes(waiting)} fit` : fit ? `Only ${fit} of ${waiting} fit` : 'No room. Sends a new truck');
  }
  function tip(c, text) {
    const { x, y } = problem.sites[c], up = y > 130, label = make('text', { dy: '.34em' }, layers.tip);
    label.textContent = text;
    const half = label.getComputedTextLength() / 2 + 18, at = Math.max(half, Math.min(1000 - half, x));
    label.setAttribute('transform', `translate(${at} ${up ? y - 72 : y + 72})`);
    layers.tip.prepend(make('rect', { x: at - half, y: (up ? y - 72 : y + 72) - 26, width: half * 2, height: 52, rx: 8 }));
  }

  /* ---------- Words and buttons ---------- */

  function say(text) {
    if (!text) {
      if (view === 'plan') {
        text = !guide.hidden ? 'You against my neural network, on the same map.' : note || 'Pick any customer to send out truck 1.';
      } else if (view === 'mine') text = 'This is your plan. Pick a route to see what was in that truck.';
      else text = answer ? verdict() : 'The network is planning on your device…';
    }
    if (status.textContent !== text) status.textContent = text;
  }
  function verdict() {
    const time = `${(answer.ms / 1000).toFixed(answer.ms < 995 ? 2 : 1)} s`;
    if (!mine) return `Planned in ${time}, on your device. Each colour is one truck. Drag any customer and it plans again.`;
    const gap = mine.distance / answer.distance - 1;
    if (Math.abs(gap) < 0.0005) return `A tie! The network took ${time}.`;
    return gap > 0 ? `The network wins: its routes are ${(gap / (1 + gap) * 100).toFixed(1)}% shorter than yours, planned in ${time}.`
      : `You win! Your routes are ${(-gap * 100).toFixed(1)}% shorter than the network’s. It took ${time}.`;
  }
  function refresh() {
    const planning = view === 'plan', all = routes();
    buttons.undo.hidden = buttons.home.hidden = !planning;
    buttons.undo.disabled = !history.length;
    buttons.home.disabled = !plan.count;
    buttons.home.classList.toggle('nudge', planning && full);
    buttons.solve.hidden = Boolean(solving);
    buttons.solve.disabled = !guide.hidden; // the guide has its own two ways to begin
    buttons.solve.textContent = planning ? 'Let the network plan' : mine ? 'Try this map again' : 'Plan it myself';
    buttons.help.setAttribute('aria-expanded', !guide.hidden);
    tabs.hidden = planning || !mine || !answer;
    tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === view));
    const you = mine || (plan.trucks.length ? { distance: plan.distance, routes: plan.trucks } : null);
    const served = planning && plan.trucks.length ? `, ${problem.sites.length - 1 - plan.waiting} of ${problem.sites.length - 1} served` : '';
    const cell = (who, result, note, more = '') => `<div><dt>${who}</dt><dd>${result ? `<b>${km(result.distance)}</b> ${plural(result.routes.length, 'truck')}${more}` : `<b>–</b> ${note}`}</dd></div>`;
    score.innerHTML = cell('You', you, 'not started', served) + cell('Network', answer, solving ? 'planning…' : 'plays after you');
    const route = chosen >= 0 ? all[chosen] : null, ids = route ? route.flatMap((s) => s.boxes) : [];
    const load = ids.reduce((sum, b) => sum + problem.boxes[b].v, 0) / (Routing.TRUCK[0] * Routing.TRUCK[1] * Routing.TRUCK[2]);
    info.innerHTML = route ? `<i style="background:${colour(chosen)}"></i>Truck ${chosen + 1}: ${boxes(ids.length)}, ${Math.round(load * 100)}% full` : planning ? (plan.waiting ? `Truck ${plan.trucks.length + 1} is empty` : 'Everything is delivered') : 'Pick a route to see its truck';
    find('gauge').style.setProperty('--full', `${Math.round(load * 100)}%`);
    truck.show(ids, route);
    drawLines();
    say();
  }

  /* ---------- Playing ---------- */

  function press(c) {
    if (view !== 'plan') { const i = routes().findIndex((r) => r.some((s) => s.c === c)); if (i >= 0) choose(i); return; }
    if (!Routing.canVisit(plan, c)) return;
    warm();
    const waiting = plan.left[c].length, before = plan.trucks.length;
    history.push({ plan: Routing.copy(plan), note, full });
    Routing.step(plan, c);
    chosen = plan.trucks.length - 1;
    layers.preview.replaceChildren();
    layers.tip.replaceChildren();
    // What just happened, and what to do next.
    const left = plan.left[c].length, name = `Truck ${plan.trucks.length}`, fresh = before && plan.trucks.length > before;
    full = plan.waiting > 0 && !problem.sites.some((_, i) => i && Routing.canVisit(plan, i) && Routing.part(plan, i).length);
    note = left ? `Only ${waiting - left} of ${waiting} boxes fitted. ${full ? `${name} is full, so send a new truck.` : 'A new truck can bring the rest.'}`
      : `${fresh ? `${name} set off and` : name} took all ${boxes(waiting)}. ${full ? 'It is full now, so send a new truck.' : 'Pick the next customer. Nearby ones keep the route short.'}`;
    if (!plan.waiting) {
      mine = { routes: plan.trucks, distance: plan.distance };
      if (hovered) hovered = 0;
      ask();
    } else refresh();
  }
  function choose(i) { picked = !(picked && chosen === i); chosen = i; refresh(); }
  function show(next) {
    view = next;
    picked = false;
    chosen = view === 'plan' ? plan.count ? plan.trucks.length - 1 : -1 : 0;
    layers.preview.replaceChildren();
    refresh();
    if (view !== 'plan' && routes().length) drive(); else stopFleet();
  }
  const warm = () => Routing.load(NETWORK).catch(() => {});

  // Asks the network. A newer question replaces an older one, so each has its own number.
  async function ask({ quiet = false } = {}) {
    const turn = solving = ++turns;
    if (!quiet) { answer = null; view = 'network'; chosen = -1; stopFleet(); refresh(); }
    try {
      await Routing.load(NETWORK);
    } catch {
      if (turn !== solving) return;
      solving = 0;
      note = 'The network could not be loaded. Check your connection and try again.';
      show('plan'); // where its button is
      return;
    }
    if (turn !== solving) return;
    const found = await Routing.solve(problem, {
      stopped: () => turn !== solving,
      // Every plan it considers, one from each first stop.
      watch: quiet || still.matches ? null : (s) => {
        const d = s.trucks.map((r) => `M${points(r).map((p) => `${p.x} ${p.y}`).join('L')}`).join('');
        make('path', { d }, layers.tries);
      },
    });
    if (!found || turn !== solving) return;
    solving = 0;
    answer = found;
    layers.tries.replaceChildren();
    if (quiet) { if (chosen >= found.routes.length) chosen = 0; refresh(); if (view === 'network') drive(); } else show('network');
  }
  function newMap() {
    solving = 0;
    clearTimeout(later);
    problem = Routing.random();
    plan = Routing.start(problem);
    history = []; answer = mine = null; view = 'plan'; chosen = -1; picked = false; note = ''; full = false;
    layers.tries.replaceChildren();
    stopFleet();
    drawSites();
    refresh();
  }

  buttons.undo.addEventListener('click', () => {
    if (!history.length) return;
    ({ plan, note, full } = history.pop());
    mine = null; // it was finished, but the network never got to answer
    chosen = plan.count ? plan.trucks.length - 1 : -1;
    refresh();
  });
  buttons.home.addEventListener('click', () => {
    history.push({ plan: Routing.copy(plan), note, full });
    Routing.step(plan, 0);
    chosen = -1;
    full = false;
    note = `Truck ${plan.trucks.length} drives home. Pick the first customer for truck ${plan.trucks.length + 1}.`;
    refresh();
  });
  const explain = (on) => { guide.hidden = !on; refresh(); };
  buttons.help.addEventListener('click', () => { if (guide.hidden && view !== 'plan') back(); explain(guide.hidden); });
  buttons.begin.addEventListener('click', () => { explain(false); dots[1].g.focus({ preventScroll: true, focusVisible: false }); preview(0); });
  buttons.watch.addEventListener('click', () => { guide.hidden = true; ask(); });
  // From the results back to planning: a finished map starts again, an unfinished plan carries on.
  function back() {
    solving = 0;
    clearTimeout(later);
    layers.tries.replaceChildren();
    if (mine) { plan = Routing.start(problem); history = []; answer = mine = null; note = ''; full = false; }
    show('plan');
  }
  buttons.solve.addEventListener('click', () => { if (view === 'plan') ask(); else back(); });
  buttons.new.addEventListener('click', newMap);
  tabs.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { if (view !== b.dataset.view) show(b.dataset.view); }));

  /* ---------- Moving customers: the network plans again ---------- */

  let dragging = 0, dragged = false, later = 0;
  function moveSite(c, x, y) {
    const site = problem.sites[c];
    site.x = Math.round(Math.max(20, Math.min(980, x)));
    site.y = Math.round(Math.max(20, Math.min(980, y)));
    Routing.move(problem);
    dots[c].g.setAttribute('transform', `translate(${site.x} ${site.y})`);
    const length = (all) => all.reduce((sum, r) => sum + points(r).reduce((d, p, i, list) => d + (i ? Math.hypot(p.x - list[i - 1].x, p.y - list[i - 1].y) : 0), 0), 0);
    if (mine) mine.distance = length(mine.routes);
    if (!mine) plan.distance = 0; // an unfinished plan starts again, see below
    if (answer) answer = { ...answer, distance: length(answer.routes) };
    stopFleet();
    refresh();
    clearTimeout(later);
    later = setTimeout(() => ask({ quiet: true }), 60);
  }
  svg.addEventListener('pointerdown', (event) => {
    dragged = false;
    const g = event.target.closest('.customer');
    if (!g || view === 'plan' || event.button) return;
    dragging = dots.findIndex((dot) => dot.g === g);
    svg.setPointerCapture(event.pointerId);
  });
  svg.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse()), site = problem.sites[dragging];
    if (!dragged && Math.hypot(at.x - site.x, at.y - site.y) < 14) return;
    if (!dragged && !mine && plan.trucks.length) { plan = Routing.start(problem); history = []; note = ''; full = false; } // the old half-plan belongs to the old map
    dragged = true;
    moveSite(dragging, at.x, at.y);
  });
  const drop = (event) => {
    if (dragging && !dragged && event.type === 'pointerup') { const c = dragging; dragging = 0; dragged = true; press(c); setTimeout(() => { dragged = false; }); return; }
    dragging = 0;
    setTimeout(() => { dragged = false; });
  };
  svg.addEventListener('pointerup', drop);
  svg.addEventListener('pointercancel', drop);

  /* ---------- The fleet drives its routes ---------- */

  let driving = 0;
  function stopFleet() { cancelAnimationFrame(driving); driving = 0; layers.fleet.replaceChildren(); }
  function drive() {
    stopFleet();
    if (still.matches) return;
    const fleet = routes().map((route, i) => {
      const path = points(route);
      const legs = path.slice(1).map((p, n) => ({ from: path[n], to: p, length: Math.hypot(p.x - path[n].x, p.y - path[n].y) }));
      const g = make('g', { class: 'van', style: `--c:${colour(i)}` }, layers.fleet);
      make('rect', { x: -22, y: -12, width: 28, height: 24, rx: 3 }, g);
      make('path', { d: 'M8 -10H18L24 -4V10H8Z', class: 'cab' }, g);
      return { g, legs, total: legs.reduce((sum, l) => sum + l.length, 0) };
    });
    let began = 0;
    const longest = Math.max(...fleet.map((v) => v.total)), pace = longest / 6500; // the longest route takes 6.5 seconds
    const tick = (now) => {
      began ||= now;
      let moving = false;
      fleet.forEach(({ g, legs, total }) => {
        let left = Math.min(total, (now - began) * pace);
        if (left < total) moving = true; else { g.style.display = 'none'; return; }
        const leg = legs.find((l) => { if (left <= l.length) return true; left -= l.length; return false; });
        const t = left / leg.length, x = leg.from.x + (leg.to.x - leg.from.x) * t, y = leg.from.y + (leg.to.y - leg.from.y) * t;
        const turn = Math.atan2(leg.to.y - leg.from.y, leg.to.x - leg.from.x) * 180 / Math.PI;
        g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(1)})${Math.abs(turn) > 90 ? ' scale(1 -1)' : ''}`);
      });
      driving = moving ? requestAnimationFrame(tick) : 0;
    };
    driving = requestAnimationFrame(tick);
  }

  /* ---------- The chosen truck in 3D ---------- */

  function createTruck(canvas) {
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); } catch { return { show() {} }; }
    const [L, W, H] = Routing.TRUCK.map((v) => v / 1000), ink = '#1A1433';
    const scene = new THREE.Scene(), hold = new THREE.Group(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
    scene.add(hold, new THREE.AmbientLight('#fff', 0.68));
    const sun = new THREE.DirectionalLight('#fff', 0.5);
    sun.position.set(3, 8, 6);
    scene.add(sun);
    camera.position.set(-9, 7.6, 12);
    camera.lookAt(0, 0, 0);
    hold.position.set(-L / 2, -H / 2, -W / 2); // the packer's corner of the truck
    const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(L, H, W)), new THREE.LineBasicMaterial({ color: ink }));
    const floor = new THREE.Mesh(new THREE.BoxGeometry(L, 0.06, W), new THREE.MeshLambertMaterial({ color: ink }));
    frame.position.set(L / 2, H / 2, W / 2);
    floor.position.set(L / 2, -0.04, W / 2);
    hold.add(frame, floor);
    const cube = new THREE.BoxGeometry(1, 1, 1), edges = new THREE.EdgesGeometry(cube), line = new THREE.LineBasicMaterial({ color: ink });
    const paints = {}, paint = (c) => (paints[c] ||= new THREE.MeshLambertMaterial({ color: c }));
    let meshes = new Map(), running = false, last = 0, key = '';

    function fit() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      const across = Math.max(4.9, 3.75 * w / h);
      Object.assign(camera, { left: -across / 2, right: across / 2, top: across * h / w / 2, bottom: -across * h / w / 2 });
      camera.updateProjectionMatrix();
      wake();
    }
    function wake() { if (!running) { running = true; last = 0; requestAnimationFrame(tick); } }
    function tick(now) {
      const by = still.matches || !last ? (last || !still.matches ? 0 : 1) : 1 - Math.exp(-(now - last) / 90);
      last = now;
      let moving = false;
      meshes.forEach((mesh) => {
        const { at, size, wait } = mesh.userData;
        if (wait > 0 && !still.matches) { mesh.userData.wait -= 16; moving = true; return; }
        mesh.visible = true;
        mesh.position.lerp(at, by);
        mesh.scale.lerp(size, by);
        if (mesh.position.distanceTo(at) > 0.004) moving = true; else mesh.position.copy(at);
      });
      renderer.render(scene, camera);
      running = moving || by === 0;
      if (running) requestAnimationFrame(tick);
    }
    new ResizeObserver(fit).observe(canvas);

    return {
      // Shows a route's load. Boxes that stay slide to their new places, new ones drop in.
      show(ids, route) {
        const next = ids.join();
        if (next === key) return;
        key = next;
        const placed = ids.length ? Routing.pack(Routing.loadOf(problem, ids)) || [] : [], kept = new Map(), stops = new Map();
        route?.forEach((s, i) => s.boxes.forEach((b) => stops.set(problem.boxes[b], i)));
        let fresh = 0;
        placed.forEach(({ box, x, y, z, l, w, h }) => {
          const at = new THREE.Vector3((x + l / 2) / 1000, (z + h / 2) / 1000, (y + w / 2) / 1000), size = new THREE.Vector3(l / 1000 - 0.008, h / 1000 - 0.008, w / 1000 - 0.008);
          let mesh = meshes.get(box);
          if (!mesh) {
            mesh = new THREE.Mesh(cube, paint('#fff'));
            mesh.add(new THREE.LineSegments(edges, line));
            mesh.position.copy(at).setY(at.y + 2.4);
            mesh.scale.copy(size);
            mesh.visible = false;
            mesh.userData.wait = fresh++ * 24;
            hold.add(mesh);
          }
          mesh.material = paint(COLOURS[stops.get(box) % COLOURS.length]);
          Object.assign(mesh.userData, { at, size });
          kept.set(box, mesh);
        });
        meshes.forEach((mesh, box) => { if (!kept.has(box)) hold.remove(mesh); });
        meshes = kept;
        wake();
      },
    };
  }

  const truck = createTruck(find('truck'));
  app.addEventListener('pointerover', warm, { once: true });
  app.addEventListener('focusin', warm, { once: true });
  newMap();
}

(() => {
  const app = document.getElementById('game-app');
  if (!app) return;
  let started = false;
  const begin = () => {
    if (started) return;
    started = true;
    watcher.disconnect();
    try { routingGame(); } catch (error) { console.warn('The routing game is unavailable:', error); app.hidden = true; }
  };
  // Set up in a quiet moment on the title screen, so it doesn't interrupt the container that carries it in.
  const watcher = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) begin(); }, { rootMargin: '300px' });
  watcher.observe(app);
  const quiet = window.requestIdleCallback || ((run) => setTimeout(run, 300));
  const soon = () => setTimeout(() => quiet(begin, { timeout: 2500 }), 1200); // after the truck has loaded up
  if (document.readyState === 'complete') soon(); else addEventListener('load', soon);
})();
