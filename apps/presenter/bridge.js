/* app.js and app.css are PresenterAI's own window, built from src/renderer in KanuTomer/Presentation-Helper.
   This file stands in for the desktop side: it searches a few notes and shows answers written in advance,
   so nothing typed here leaves the page. */
if (!new URLSearchParams(location.search).has('view')) history.replaceState(null, '', '?view=presenter');

const NOTES = [
  { name: 'neural-3l-sdvrp', at: 'README', about: 'neural network truck routing route pytorch attention model reinforcement learning machine deep ai delivery logistics docker python results fast speed distance genetic',
    say: 'I trained a neural network to plan delivery routes where every truck’s load can really be packed. It learned by trial and error, with no example solutions.',
    points: ['On 100 test problems with large, splittable orders, its routes averaged 10,503 against 10,839 for a genetic algorithm.', 'It took 0.20 seconds a problem; the genetic algorithm took 9.3.', 'Built with Python, PyTorch and Docker.'],
    challenged: 'When orders can’t be split, it does no better than the genetic algorithms.' },
  { name: 'GA-based-Truck-Loading', at: 'README', about: 'dissertation thesis genetic algorithm ga truck loading 3d packing boxes routes split university research optimization',
    say: 'My dissertation studied truck routing with 3D loading, where one customer’s order can be split across several trucks.',
    points: ['A genetic algorithm plans the routes and packs each truck.', 'Every load can be replayed box by box in 3D.', 'The proposed model runs as a public demo.'],
    challenged: 'My later neural network finds shorter routes on large, splittable orders, and finds them faster.' },
  { name: 'AI-Data-Analyst', at: 'README', about: 'logiquery sql query database data analyst agent question english postgresql postgres fastapi python safe secure security checked check trust guard llm web',
    say: 'LogiQuery turns a plain English question into SQL, then shows the answer, the table and the query behind it. Nothing the AI writes is trusted.',
    points: ['Each query is checked, limited to reading, capped and timed out.', 'It runs as a database user that can’t write.', 'On 20 held-out questions, accuracy rose from 25% with table names alone to 100% with the full agent.'],
    challenged: 'Twenty questions is a small test. On 30 harder ones it averages 74%, and the data is synthetic. A small open model I fine-tuned on a laptop reached 85% on the first twenty.' },
  { name: 'tribit-connect', at: 'README', about: 'tribit speaker bluetooth protocol reverse engineer engineered engineering windows app widget c++ cpp eq equalizer audio sound music hardware',
    say: 'I reverse-engineered the Bluetooth protocol of a Tribit speaker, then built a Windows app and widget around it.',
    points: ['Nine EQ bands you can change while music plays.', 'Your own curves can be saved to the speaker’s EQ button.', 'The Windows app is written in C++.'],
    challenged: 'It is made for one speaker, the XSound Plus 2.' },
  { name: 'Bandwave', at: 'README', about: 'bandwave sony earbuds headphones bluetooth windows app widget noise cancelling battery eq audio sound music',
    say: 'Bandwave is a Windows 11 app and widget that controls Sony earbuds and headphones without your phone.',
    points: ['Shows the left, right and case batteries.', 'Switches noise cancelling and ambient sound.', 'Shapes the sound with your own EQs.'],
    challenged: 'It started with one model, the WF-C710N. Other Sony devices may be listed as not supported yet.' },
  { name: 'Presentation-Helper', at: 'README', about: 'presenterai presenter presentation copilot assistant documents local private privacy search typescript electron sqlite windows desktop overlay llm',
    say: 'This window is PresenterAI. It finds the supporting detail in your own documents while you present.',
    points: ['Your documents and the search index stay on your PC.', 'Up to five matching passages go to the model with your question.', 'Built with TypeScript, Electron, .NET and SQLite.'],
    challenged: 'On this page the answers were written in advance. The desktop app writes them with an OpenAI model.' },
  { name: 'Web projects', at: 'Lexora, SnapBot and SafeGuard', about: 'web website full stack fullstack lexora snapbot safeguard react next.js nextjs node.js nodejs express mongodb supabase chatbot students notes college mobile native frontend backend',
    say: 'I’ve built several full-stack web apps.',
    points: ['Lexora: a moderated library where college students share notes and past papers.', 'SnapBot: an open-source chatbot that answers visitors from your own pages and files.', 'SafeGuard: a personal safety project with a React dashboard and a React Native app.'],
    challenged: 'SafeGuard is a learning project, not a real emergency service.' },
];
// The example questions, answered from a made-up quarterly review. Then questions about the person rather than a project.
// All matched by phrase.
const ABOUT = [
  { ask: /\bthis quarter\b/i, name: 'Quarterly review.pptx', at: 'Slide 3',
    say: 'It was a good quarter. Revenue grew 12%, and most of that came from customers who renewed early.',
    points: ['Renewals reached 91%, up from 86%.', 'The new plan brought in a third of the growth.', 'Support tickets fell, even with more customers.'],
    challenged: 'Some renewals came early, so expect slower growth next quarter.' },
  { ask: /\bcosts?\b.*\b(up|higher|rise|rose|increase)/i, name: 'Quarterly review.pptx', at: 'Slide 7',
    say: 'Costs rose 6%, mainly because we moved to a second warehouse a month earlier than planned.',
    points: ['The move was a one-off cost.', 'Delivery time fell from four days to two.', 'Without the move, costs were flat.'],
    challenged: 'Rent for the second site stays in the budget, and faster delivery has to earn it back.' },
  { ask: /\bnext steps?\b/i, name: 'Quarterly review.pptx', at: 'Slide 11',
    say: 'There are three: finish the warehouse move, open the new plan to everyone, and review prices in spring.',
    points: ['The move finishes this month.', 'The new plan opens to all customers after that.', 'The price review needs a decision from this group.'],
    challenged: 'If the move slips, the new plan slips with it.' },
  { ask: /\b(contact|reach|e-?mail|hire|hiring|available|availability|freelance|internship|job|cv|resume)\b|\bget in touch\b/i,
    say: 'The best way to reach me is email: kanutomer2008@gmail.com.',
    points: ['You can also find me on LinkedIn, at linkedin.com/in/kanu-tomer.', 'My code is on GitHub, at github.com/KanuTomer.', 'All three are linked at the bottom of this page.'],
    challenged: 'I haven’t put my availability on this page, so please ask me directly.' },
  { ask: /\b(best|favou?rite|proudest|biggest|start with|look at first)\b/i,
    say: 'Start with the neural truck routing. It’s the first project on this page.',
    points: ['A neural network plans the routes, and every truck’s load can really be packed.', 'With large, splittable orders its routes were 2.9% shorter than a genetic algorithm’s.', 'You can plan the same deliveries yourself here and compare.'],
    challenged: 'For something you can use today, try LogiQuery. It’s live.' },
  { ask: /\b(who are you|who is kanu|about (yourself|you|kanu)|introduce|your (background|story))\b/i,
    say: 'I’m Kanu Tomer, a full-stack developer working in AI and route optimization.',
    points: ['AI and optimization for logistics, such as truck routing and loading.', 'Full-stack web apps.', 'Windows apps for audio gear.'],
    challenged: 'Each of those has a project on this page that you can try.' },
  { ask: /\b(study|studied|degree|university|college|education|thesis|dissertation)\b/i,
    say: 'My dissertation studied truck routing with 3D loading, where one customer’s order can be split across several trucks.',
    points: ['A genetic algorithm plans the routes and packs each truck.', 'Every load can be replayed box by box in 3D.', 'The proposed model runs as a public demo.'],
    challenged: 'My later neural network finds shorter routes on large, splittable orders, and finds them faster.' },
  { ask: /\b(skills?|languages?|tech stack|stack|tools?|technolog(y|ies))\b/i,
    say: 'I work with Python, TypeScript and C++, among others.',
    points: ['AI and data: PyTorch, FastAPI and PostgreSQL.', 'Web: React, Node.js and Supabase.', 'Shipping: Docker and GitHub Actions.'],
    challenged: 'Every project here links to its code, so you can judge for yourself.' },
];
const NONE = { say: 'None of the notes on this page cover that.', points: ['Try one of the questions above.', 'Try a topic, such as logistics or audio.', 'Try a project name.'], challenged: 'Email me and I’ll answer it myself.' };
const FILLER = new Set('a an and any are as at be been by can could did do does ever for from had has have he his how i in into is it its kanu kind know made make me my of on or project projects she show tell that the their them there they this to use used uses using was were what when where which who why will with work worked working would you your about built build'.split(' '));

const wordsOf = (text) => text.toLowerCase().match(/[a-z0-9+#]+(?:\.js)?/g) || [];
const stem = (word) => (word.length > 4 ? word.replace(/(ings?|ers?|ed|es|s|e)$/, '') : word);
function findNotes(question) {
  const terms = [...new Set(wordsOf(question).filter((w) => !FILLER.has(w)).map(stem))];
  const index = NOTES.map((note) => ({ note, words: new Set(wordsOf(`${note.about} ${note.name}`).map(stem)) }));
  const has = (d, t) => d.words.has(t) || (t.length > 3 && [...d.words].some((w) => w.startsWith(t)));
  // Rare words count for more.
  const weight = (t) => Math.log(1 + NOTES.length / Math.max(1, index.filter((d) => has(d, t)).length));
  return index.map((d) => ({ note: d.note, score: terms.reduce((s, t) => s + (has(d, t) ? weight(t) : 0), 0) }))
    .filter((d) => d.score > 0).sort((a, b) => b.score - a.score).map((d) => d.note);
}

(() => {
  const listeners = { status: [], draft: [], command: [] };
  const on = (kind) => (callback) => { listeners[kind].push(callback); return () => { listeners[kind] = listeners[kind].filter((c) => c !== callback); }; };
  const fire = (kind, value) => listeners[kind].forEach((callback) => callback(value));
  const nothing = () => () => {};
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const SAMPLES = ['How did we do this quarter?', 'Why did costs go up?', 'What are the next steps?'];
  let operation = 0, heard = 0, cancelled = false;
  // The window keeps its size while an answer is on its way, then moves once to fit it.
  let holding = false, height = 0;
  const sendHeight = () => parent.postMessage({ from: 'presenter', height }, '*');

  let status = {
    workspace: { mode: 'presenter' }, appearance: { glassHaze: 0.62, liveGlass: false },
    operation: 'idle', operationTimings: {}, listening: false, audioSource: 'System audio', temporaryAudioExists: false,
    helperAvailable: true, helperState: 'ready', audioDevices: [], shortcutWarnings: [], shortcutRegistrations: [],
    capture: { requested: true, electronReported: true, verifiedResults: [] },
    clickThrough: { enabled: false, recoveryShortcut: 'Control+Shift+I', recoveryAvailable: false },
    privacyConsent: { requiredVersion: 4, acceptedVersion: 4, satisfied: true },
    sessionUsage: { sessionId: 'portfolio', startedAt: new Date().toISOString(), actualUsd: 0, inputTokens: 0, outputTokens: 0, reasoningTokens: 0, unpricedRequests: 0, pricingVersion: 'none' },
  };
  function set(change) { status = { ...status, ...change }; fire('status', status); }
  const stage = (name, kind) => set({ operation: name, operationKind: kind, operationId: `demo-${operation}`, stageStartedAt: new Date().toISOString(), listening: name === 'listening' });
  const idle = () => set({ operation: 'idle', operationKind: undefined, operationId: undefined, listening: false });
  // The app starts on Code answers; these notes suit its Presenter style.
  const presenterStyle = () => fire('command', 'format');

  async function ask(question) {
    operation += 1; cancelled = false;
    holding = true;
    // Sending puts the app back on Code answers. Switching now lands in the same redraw, so nothing flickers.
    presenterStyle(); await wait(30);
    stage('retrieving', 'typed'); await wait(350);
    if (!cancelled) { stage('generating', 'typed'); await wait(450); }
    idle();
    setTimeout(() => { holding = false; sendHeight(); typeNext(); }, 150);
    if (cancelled) return { ok: false, error: { code: 'cancelled', message: 'Cancelled.', retryable: true } };
    const about = ABOUT.find((note) => note.ask.test(question));
    const found = about ? [{ name: 'This page', at: 'Portfolio', ...about }] : findNotes(question), best = found[0] || NONE;
    return { ok: true, response: {
      responseStyle: 'presenter', category: 'QUESTION', support: found.length ? 'document-supported' : 'unsupported-project-claim', evidenceIssue: 'none',
      say: best.say, keyPoints: best.points, ifChallenged: best.challenged,
      evidence: found.slice(0, 3).map((n) => ({ chunkId: n.name, documentName: n.name, location: n.at })),
    } };
  }
  function draft(text) {
    fire('draft', { operationId: `demo-${operation}`, text, durationMs: 2400, endpointId: 'demo', endpointName: 'System audio', createdAt: new Date().toISOString() });
  }
  async function toggleListening() {
    if (status.listening) {
      stage('transcribing', 'audio'); await wait(700); idle();
      draft(SAMPLES[heard++ % SAMPLES.length]);
    } else {
      operation += 1; stage('listening', 'audio');
    }
    return { ok: true };
  }
  const refuse = (message) => async () => { throw new Error(message); };

  window.presenter = new Proxy({
    getStatus: async () => status, getSettings: async () => ({ glassHaze: 0.62, liveGlass: false }), listDocuments: async () => [], getUsage: async () => ({ entries: [] }),
    getApiKeyStatus: async () => ({ configured: true, masked: true, protection: 'unavailable' }),
    ask, askAboutScreen: ask, toggleListening,
    cancel: async () => { cancelled = true; idle(); return { ok: true }; },
    attachScreenshot: refuse('Not on this page.'), requestSetup: refuse('Setup is part of the desktop app.'), setClickThrough: refuse('Click-through needs the desktop app.'),
    copyCode: (code) => navigator.clipboard.writeText(code),
    resizePresenter: async (wanted) => { height = wanted; if (!holding) sendHeight(); },
    getGlassDisplay: refuse('No live glass here.'),
    onStatus: on('status'), onTranscriptDraft: on('draft'), onPresenterCommand: on('command'),
  }, { get: (known, name) => known[name] ?? (String(name).startsWith('on') ? nothing : async () => undefined) });

  // A question from the portfolio page is typed into the app's own box and sent. One that comes while the app is still
  // starting or answering waits its turn. Only the latest is kept.
  let next = '', started = false, typing = false;
  async function typeNext() {
    const box = document.querySelector('.question-box textarea');
    if (!next || !box || !started || typing || holding || status.operation !== 'idle') return;
    typing = true;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(box, next);
    next = '';
    box.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(60);
    fire('command', 'send');
    await wait(200);
    typing = false;
    typeNext();
  }
  addEventListener('message', (event) => {
    if (event.source !== parent || typeof event.data?.ask !== 'string' || ['listening', 'transcribing'].includes(status.operation)) return;
    next = event.data.ask;
    typeNext();
  });
  if (parent !== window) parent.postMessage({ from: 'presenter', ready: true }, '*');
  addEventListener('load', () => setTimeout(() => {
    presenterStyle();
    setTimeout(() => { started = true; typeNext(); }, 100);
  }, 150));
})();
