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
    if (stage.startsWith('RUNNING')) {
      el.dataset.stage = 'awake';
      text.textContent = 'The demo is running right now.';
    } else if (stage === 'SLEEPING') {
      el.dataset.stage = 'asleep';
      text.textContent = 'The demo is asleep. Opening it takes about a minute.';
    } else if (['BUILDING', 'APP_STARTING'].includes(stage)) {
      el.dataset.stage = 'asleep';
      text.textContent = 'The demo is starting. Give it a minute.';
    } else {
      text.textContent = 'The demo is offline right now.';
    }
  } catch {
    // Offline or blocked: the plain label in the HTML is still true.
  }
})();

/* ---------- Copy the email address ---------- */

(function () {
  const button = document.getElementById('copy-mail'), said = document.getElementById('copy-said'), mail = document.querySelector('.mail');
  let back = 0;
  button.hidden = false;
  button.addEventListener('click', async () => {
    let copied = true;
    try { await navigator.clipboard.writeText(mail.textContent); } catch {
      // Not allowed here: select the address and ask the browser to copy that.
      getSelection().selectAllChildren(mail);
      copied = document.execCommand('copy');
    }
    button.textContent = copied ? 'Copied' : 'Press Ctrl+C';
    said.textContent = copied ? 'Email address copied' : 'The address is selected. Press Ctrl+C to copy it.';
    clearTimeout(back);
    back = setTimeout(() => { button.textContent = 'Copy'; said.textContent = ''; }, 2500);
  });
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
