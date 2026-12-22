/* ---------- The truck in the top bar shows where you are ---------- */

(function () {
  const road = document.getElementById('road');
  const contact = document.querySelector('.bar-contact'), footer = document.querySelector(contact.hash);
  const links = [...road.querySelectorAll('a')], sections = links.map((link) => document.querySelector(link.hash));
  let from = [], footerAt = Infinity, queued = false;

  // Where each project starts. Measured only when the layout changes.
  function measure() {
    from = sections.map((section) => section.getBoundingClientRect().top + scrollY);
    // The page may end before the footer gets as high as the other sections do.
    footerAt = Math.min(footer.getBoundingClientRect().top + scrollY, document.documentElement.scrollHeight - innerHeight * 0.6 - 4);
    show();
  }
  function show() {
    queued = false;
    const y = scrollY + innerHeight * 0.4, current = y >= footerAt ? links.length : from.findLastIndex((top) => top <= y);
    [...links, contact].forEach((link, i) => {
      if (i === current) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
      link.classList.toggle('delivered', i < current);
    });
    road.style.setProperty('--roll', `${Math.round(scrollY / 3) % 360}deg`);
  }
  addEventListener('scroll', () => {
    if (!queued) { queued = true; requestAnimationFrame(show); }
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

/* ---------- Scrolling: a wheel glides, and the page comes to rest on whole projects ---------- */

// Trackpads and touch scroll smoothly by themselves, but a notched wheel moves the page in steps, and the containers
// fly with the page. This turns the steps into one movement. And when any kind of scrolling stops partway through a
// delivery, the page goes on to the arriving project by itself, or back if it was going up (restingPlace in truck.js).
(function () {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const WHEEL = 13, DELIVERY = 5.5; // how quickly each kind of movement closes in on its goal
  let goal = 0, at = 0, speed = 0, pull = WHEEL, last = 0, moving = 0;
  let down = true, seen = scrollY, touching = false, waiting = 0;

  function stop() { cancelAnimationFrame(moving); moving = 0; speed = 0; settleSoon(400); }
  // A spring without bounce. It carries its speed over when the goal changes, so the movements blend.
  function glide(now) {
    if (Math.abs(scrollY - at) > 3) { stop(); return; } // something else scrolled the page: let it
    const seconds = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60), off = at - goal, push = speed + pull * off, fade = Math.exp(-pull * seconds);
    last = now;
    at = goal + (off + push * seconds) * fade;
    speed = (speed - pull * push * seconds) * fade;
    const there = Math.abs(at - goal) < 0.6 && Math.abs(speed) < 12;
    if (there) at = goal;
    scrollTo({ top: at, behavior: 'instant' });
    if (Math.abs(scrollY - at) >= 1.5) at = scrollY; // the end of the page
    if (there) { moving = 0; speed = 0; settleSoon(60); } else moving = requestAnimationFrame(glide);
  }
  function go(to, how) {
    if (!moving) { at = scrollY; speed = 0; last = 0; }
    goal = Math.max(0, Math.min(document.documentElement.scrollHeight - innerHeight, to));
    pull = how;
    moving ||= requestAnimationFrame(glide);
  }
  function settle() {
    if (touching || calm.matches || document.hidden || (moving && pull === DELIVERY)) return;
    const place = window.restingPlace?.(moving ? goal : scrollY, down);
    if (place !== null && place !== undefined) go(place, DELIVERY);
  }
  function settleSoon(ms) { clearTimeout(waiting); waiting = setTimeout(settle, ms); }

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
    if (!event.deltaY || event.ctrlKey || event.shiftKey || event.defaultPrevented || calm.matches) return;
    const toEnd = event.deltaY > 0;
    if (scrollsInside(event.target, toEnd)) return;
    const notched = event.deltaMode === 1 || (event.wheelDeltaY && Math.abs(event.wheelDeltaY) % 120 === 0);
    if (moving && pull === DELIVERY) {
      // On its way already. Turning back turns it around; more of the same is not needed.
      event.preventDefault();
      if (toEnd !== down) {
        down = toEnd;
        const place = window.restingPlace?.(at, down);
        if (place !== null && place !== undefined) go(place, DELIVERY);
      }
      return;
    }
    if (!notched) { if (moving) stop(); return; }
    event.preventDefault();
    down = toEnd;
    go((moving ? goal : scrollY) + (event.deltaMode === 1 ? event.deltaY * 33 : event.deltaY), WHEEL);
    settleSoon(130);
  }
  addEventListener('wheel', onWheel, { passive: false });
  // The apps from this site pass their wheel on. LogiQuery is another site, so the browser handles it there.
  document.querySelectorAll('iframe').forEach((frame) => {
    const listen = () => { try { frame.contentWindow.addEventListener('wheel', onWheel, { passive: false }); } catch { /* another site */ } };
    frame.addEventListener('load', listen);
    listen();
  });
  // Every other way of scrolling: wait until it has stopped.
  addEventListener('scroll', () => {
    if (moving) { seen = scrollY; return; }
    if (scrollY !== seen) down = scrollY > seen;
    seen = scrollY;
    settleSoon(170);
  }, { passive: true });
  addEventListener('touchstart', () => { touching = true; stop(); }, { passive: true });
  ['touchend', 'touchcancel'].forEach((type) => addEventListener(type, (event) => { touching = event.touches.length > 0; settleSoon(170); }, { passive: true }));
  ['keydown', 'pointerdown', 'click', 'hashchange'].forEach((type) => addEventListener(type, () => { if (moving) stop(); }, { capture: true, passive: true }));
})();
