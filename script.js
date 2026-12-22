/* ---------- The road in the top bar: a truck that tracks your place on the page ---------- */

(function () {
  const road = document.getElementById('road');
  const truck = document.getElementById('road-truck');
  const links = [...road.querySelectorAll('a')];
  const contact = document.querySelector('.bar-contact'), footer = document.querySelector(contact.hash);
  const sections = links.map((link) => document.querySelector(link.hash));
  let marks = [], footerAt = Infinity;
  let queued = false;

  // Pair each scroll position with a spot on the road. Measured only when the layout changes.
  function measure() {
    const left = road.getBoundingClientRect().left;
    marks = [{ y: innerHeight * 0.4, x: 20 }]; // 20 = half the truck, so it stays on the road
    links.forEach((link, i) => {
      const box = link.getBoundingClientRect();
      marks.push({ y: sections[i].getBoundingClientRect().top + scrollY, x: box.left - left + box.width / 2 });
    });
    const end = document.documentElement.scrollHeight - innerHeight * 0.6;
    // The page may end before the footer gets as high as the other sections do.
    footerAt = Math.min(footer.getBoundingClientRect().top + scrollY, end - 4);
    marks.push({ y: Math.max(end, marks[marks.length - 1].y + 1), x: road.clientWidth - 20 });
    move();
  }

  function move() {
    queued = false;
    if (!marks.length) return; // scrolled before the first measurement, which calls this again
    const y = scrollY + innerHeight * 0.4;
    let i = 1;
    while (i < marks.length - 1 && marks[i].y < y) i += 1;
    const a = marks[i - 1], b = marks[i];
    const t = Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y)));
    truck.style.transform = `translateX(${(a.x + (b.x - a.x) * t).toFixed(1)}px)`;
    const spots = [...links.map((link, n) => [link, marks[n + 1].y]), [contact, footerAt]];
    spots.forEach(([link, from], n) => {
      if (from <= y && (n === spots.length - 1 || spots[n + 1][1] > y)) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
  }

  addEventListener('scroll', () => {
    if (!queued) { queued = true; requestAnimationFrame(move); }
  }, { passive: true });
  addEventListener('resize', measure);
  new ResizeObserver(measure).observe(document.body);
})();

/* ---------- Real status of the Hugging Face demo ---------- */

(async function () {
  const el = document.getElementById('demo-status');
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
})();

/* ---------- Dropdowns glide open and shut ---------- */

// Pressing again halfway turns them around from where they are.
document.documentElement.classList.add('js');
document.querySelectorAll('details').forEach((box) => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let gliding = null, opening = box.open;
  box.classList.toggle('unfolded', opening);
  box.querySelector('summary').addEventListener('click', (event) => {
    event.preventDefault();
    opening = !opening;
    const from = box.offsetHeight;
    gliding?.cancel();
    box.open = opening;
    const to = box.offsetHeight;
    box.open = true;
    requestAnimationFrame(() => box.classList.toggle('unfolded', opening));
    gliding = box.animate({ height: [`${from}px`, `${to}px`] }, { duration: calm.matches ? 0 : 380, easing: 'cubic-bezier(.2, .8, .2, 1)' });
    box.style.overflow = 'hidden'; // only while moving, so focus rings are never cut off
    gliding.onfinish = () => { box.open = opening; box.style.overflow = ''; gliding = null; };
  });
  // Opened by the browser itself, for example by find-in-page.
  box.addEventListener('toggle', () => {
    if (gliding) return;
    opening = box.open;
    box.classList.toggle('unfolded', opening);
  });
});

/* ---------- A mouse wheel glides ---------- */

// Trackpads and touch already scroll smoothly, but a notched wheel moves the page in steps, and the containers fly
// with the page. This turns the steps into one movement. Everything else keeps the browser's own scrolling.
(function () {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let goal = 0, at = 0, last = 0, moving = 0;

  const stop = () => { cancelAnimationFrame(moving); moving = 0; };
  function glide(now) {
    if (Math.abs(scrollY - at) > 3) { stop(); return; } // something else scrolled the page: let it
    const seconds = Math.min(0.05, (now - last) / 1000 || 1 / 60);
    last = now;
    at += (goal - at) * (1 - Math.exp(-seconds * 9));
    if (Math.abs(goal - at) < 0.5) at = goal;
    scrollTo({ top: at, behavior: 'instant' });
    at = Math.abs(scrollY - at) < 1.5 ? at : scrollY; // the browser may round it
    moving = at === goal ? 0 : requestAnimationFrame(glide);
  }
  // Is the pointer over something that can still scroll this way by itself?
  function scrollsInside(target, down) {
    for (let el = target; el && el.nodeType === 1 && el !== document.documentElement; el = el.parentElement) {
      const room = el.scrollHeight - el.clientHeight;
      if (room < 2 || (down ? el.scrollTop > room - 2 : el.scrollTop < 1)) continue;
      const root = el === el.ownerDocument.documentElement, { overflowY } = el.ownerDocument.defaultView.getComputedStyle(el);
      if (/auto|scroll/.test(overflowY) || (root && overflowY !== 'hidden')) return true;
    }
    return false;
  }
  function onWheel(event) {
    const notched = event.deltaMode === 1 || (event.wheelDeltaY && Math.abs(event.wheelDeltaY) % 120 === 0);
    if (!notched || !event.deltaY || event.ctrlKey || event.shiftKey || event.defaultPrevented || calm.matches) { if (event.deltaY) stop(); return; }
    if (scrollsInside(event.target, event.deltaY > 0)) return;
    event.preventDefault();
    if (!moving) { goal = at = scrollY; last = 0; }
    const step = event.deltaMode === 1 ? event.deltaY * 33 : event.deltaY;
    goal = Math.max(0, Math.min(document.documentElement.scrollHeight - innerHeight, goal + step));
    moving ||= requestAnimationFrame(glide);
  }
  addEventListener('wheel', onWheel, { passive: false });
  // The apps from this site pass their wheel on. LogiQuery is another site, so the browser handles it there.
  document.querySelectorAll('iframe').forEach((frame) => {
    const listen = () => { try { frame.contentWindow.addEventListener('wheel', onWheel, { passive: false }); } catch { /* another site */ } };
    frame.addEventListener('load', listen);
    listen();
  });
  ['keydown', 'pointerdown', 'click', 'hashchange'].forEach((type) => addEventListener(type, stop, { capture: true, passive: true }));
})();
