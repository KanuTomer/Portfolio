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
