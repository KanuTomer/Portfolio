/* The neural route builder, running in the browser: a port of KanuTomer/neural-3l-sdvrp.
   The trucks, the packer, the network and the clean-up follow the same rules as the Python version
   (simulator.py, packer.py, route_model.py, split.py), so the same problem gets the same routes. */
const Routing = (() => {
  const TRUCK = [4000, 1800, 1800], EPS = 1e-6, GRID = 1000, TOTALS = 14;
  const TRUCK_VOLUME = TRUCK[0] * TRUCK[1] * TRUCK[2];

  /* ---------- Problems: a depot and customers, each with boxes to deliver ---------- */

  // A box's numbers for the network: 14 running totals of a load that holds only this box.
  function boxTotals({ l, w, h }) {
    const [a, b, c] = [Math.round(l), Math.round(w), Math.round(h)].sort((x, y) => y - x).map((v, i) => v / TRUCK[i]);
    const v = a * b * c;
    return [v, v * v, 0.02, a, b, c, b > 0.5 ? 0.1 : 0, c > 1 / 3 ? 0.1 : 0, a * b, b * c, a * c, a > 0.5 ? 0.1 : 0, c / 10, a * b];
  }
  const LARGEST = [3, 4, 5, 13]; // these totals keep the largest box; the others add up
  function addTotals(x, y) {
    const out = x.map((v, i) => v + y[i]);
    LARGEST.forEach((i) => { out[i] = Math.max(x[i], y[i]); });
    out[1] = out[0] ** 2;
    return out;
  }
  const NOTHING = Array(TOTALS).fill(0);

  // sites: [{ x, y, boxes: [{ l, w, h }] }], the depot first and without boxes.
  function prepare(sites) {
    const boxes = [], own = [];
    sites.forEach((site, c) => {
      own.push((site.boxes || []).map(({ l, w, h }) => boxes.push({ l, w, h, v: l * w * h, customer: c, totals: boxTotals({ l, w, h }) }) - 1));
    });
    const problem = { sites: sites.map(({ x, y }) => ({ x, y })), boxes, own, bySize: own.map((ids) => [...ids].sort((a, b) => boxes[b].v - boxes[a].v)) };
    problem.totals = own.map((ids) => ids.reduce((sum, b) => addTotals(sum, boxes[b].totals), NOTHING));
    return move(problem);
  }
  // Works out the distances again after a site has moved.
  function move(problem) {
    problem.dist = problem.sites.map((a) => problem.sites.map((b) => Math.hypot(a.x - b.x, a.y - b.y)));
    return problem;
  }
  // Like the project's own test problems: 20 customers who each order about a quarter of a truck.
  function random(customers = 20) {
    const between = (a, b) => a + Math.random() * (b - a), size = (a, b) => Math.round(between(a, b) * 230) / 100;
    const sites = [{ x: Math.round(between(350, 650)), y: Math.round(between(350, 650)) }];
    while (sites.length <= customers) {
      const spot = { x: Math.round(between(30, 970)), y: Math.round(between(30, 970)) };
      if (sites.some((s) => Math.hypot(s.x - spot.x, s.y - spot.y) < 85)) continue; // far enough apart to click
      do {
        spot.boxes = Array.from({ length: 10 + Math.floor(Math.random() * 9) }, () => ({ l: size(50, 800), w: size(50, 500), h: size(20, 300) }));
      } while (!pack(spot.boxes.map((b) => ({ ...b, v: b.l * b.w * b.h }))));
      sites.push(spot);
    }
    return prepare(sites);
  }

  /* ---------- The packer: does this load fit, and where does each box go? ---------- */

  const ORDERS = [null, (a, b) => b.v - a.v, (a, b) => b.l * b.w - a.l * a.w, (a, b) => b.h - a.h];
  function place(boxes) {
    let spaces = [[0, 0, 0, ...TRUCK]];
    const placed = [];
    for (const box of boxes) {
      const { l: a, w: b, h: c } = box, longest = Math.max(a, b, c) - EPS;
      const turns = [[a, b, c], [a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a]];
      let done = false;
      for (let i = 0; i < spaces.length && !done; i++) {
        const [x, y, z, L, W, H] = spaces[i];
        if (longest > L && longest > W && longest > H) continue;
        let least = Infinity, turn = null;
        for (const t of turns) {
          if (t[0] > L + EPS || t[1] > W + EPS || t[2] > H + EPS) continue;
          const spare = Math.max(L - t[0], 0) * Math.max(W - t[1], 0) * Math.max(H - t[2], 0);
          if (spare < least) { least = spare; turn = t; }
        }
        if (!turn) continue;
        const [l, w, h] = turn;
        placed.push({ box, x, y, z, l, w, h });
        const rest = [[x + l, y, z, L - l, W, H], [x, y + w, z, l, W - w, H], [x, y, z + h, l, w, H - h]].filter((s) => s[3] > EPS && s[4] > EPS && s[5] > EPS);
        spaces.splice(i, 1);
        spaces = rest.concat(spaces);
        done = true;
      }
      if (!done) return null;
    }
    return placed;
  }
  // The same four tries as in the project: as given, then by volume, by footprint and by height.
  function pack(boxes) {
    let volume = 0;
    for (const box of boxes) volume += box.v;
    if (volume > TRUCK_VOLUME * (1 + 1e-9)) return null;
    for (const order of ORDERS) {
      const placed = place(order ? [...boxes].sort(order) : boxes);
      if (placed) return placed;
    }
    return null;
  }
  const loadOf = (problem, ids) => ids.map((b) => problem.boxes[b]);

  /* ---------- One delivery plan in the making. The player and the network both use this. ---------- */

  function start(problem) {
    return {
      problem, at: 0, load: [], count: 0, totals: NOTHING, trucks: [], distance: 0, visited: new Set(),
      left: problem.bySize.map((ids) => [...ids]), leftTotals: [...problem.totals], waiting: problem.sites.length - 1,
    };
  }
  const copy = (s) => ({ ...s, load: [...s.load], visited: new Set(s.visited), left: [...s.left], leftTotals: [...s.leftTotals], trucks: s.trucks.map((t) => [...t]) });
  const inOrder = (ids) => [...ids].sort((a, b) => a - b);
  const canVisit = (s, c) => (c ? s.left[c].length > 0 && !s.visited.has(c) : s.count > 0);

  // The customer's waiting boxes that the truck can still take: all of them, or the largest that fit.
  function part(s, c) {
    const { problem, load } = s, waiting = s.left[c];
    if (pack(loadOf(problem, [...load, ...inOrder(waiting)]))) return waiting;
    const taken = [], refused = new Set();
    for (const b of waiting) {
      const { l, w, h } = problem.boxes[b], kind = `${l} ${w} ${h}`;
      if (refused.has(kind)) continue;
      if (pack(loadOf(problem, [...load, ...inOrder([...taken, b])]))) taken.push(b); else refused.add(kind);
    }
    return taken;
  }
  // Drive to customer c, or home for c = 0. A truck with no room for any of the boxes goes home first.
  function step(s, c) {
    const { dist, boxes } = s.problem;
    const some = c && s.count ? part(s, c) : [];
    if (s.count && !some.length) {
      s.distance += dist[s.at][0];
      Object.assign(s, { at: 0, load: [], count: 0, totals: NOTHING, visited: new Set() });
    }
    if (!c) return s;
    const taken = s.count ? some : s.left[c]; // an empty truck takes the whole order
    if (!s.count) s.trucks.push([]);
    s.distance += dist[s.at][c];
    s.trucks[s.trucks.length - 1].push({ c, boxes: inOrder(taken) });
    s.load.push(...inOrder(taken));
    s.totals = taken.reduce((sum, b) => addTotals(sum, boxes[b].totals), s.totals);
    s.left[c] = s.left[c].filter((b) => !taken.includes(b));
    s.leftTotals[c] = s.left[c].reduce((sum, b) => addTotals(sum, boxes[b].totals), NOTHING);
    s.count += 1;
    s.at = c;
    s.visited.add(c);
    if (!s.left[c].length) s.waiting -= 1;
    if (!s.waiting) { s.distance += dist[c][0]; s.count = 0; } // the last truck drives home
    return s;
  }

  /* ---------- The network ---------- */

  const D = 128, HEADS = 8, HEAD = D / HEADS;
  let net = null;
  function half(bits) {
    const e = (bits >> 10) & 31, f = bits & 1023, sign = bits & 32768 ? -1 : 1;
    return sign * (e ? 2 ** (e - 15) * (1 + f / 1024) : 2 ** -14 * (f / 1024));
  }
  function unpack({ where, data }) {
    const raw = atob(data), all = new Float32Array(raw.length / 2);
    for (let i = 0; i < all.length; i++) all[i] = half(raw.charCodeAt(2 * i) | (raw.charCodeAt(2 * i + 1) << 8));
    const table = (name) => { const [from, ...shape] = where[name]; return all.subarray(from, from + shape.reduce((a, b) => a * b, 1)); };
    const linear = (name) => ({ w: table(`${name}.weight`), b: where[`${name}.bias`] && table(`${name}.bias`) });
    // The predictor's tables are stored the other way round.
    const turned = (name, bias) => {
      const [, rows, cols] = where[name], w = table(name), out = new Float32Array(w.length);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out[c * rows + r] = w[r * cols + c];
      return { w: out, b: table(bias) };
    };
    net = {
      depot: linear('depot_in'), customer: linear('customer_in'), last: linear('encoder.3'), keys: linear('keys'), context: linear('context'), mix: linear('mix'),
      layers: [0, 1, 2].map((i) => ({ n1: linear(`encoder.${i}.norm1`), n2: linear(`encoder.${i}.norm2`), qkv: linear(`encoder.${i}.qkv`), out: linear(`encoder.${i}.out`), up: linear(`encoder.${i}.ff.0`), down: linear(`encoder.${i}.ff.2`) })),
      pair: [linear('pair.0'), linear('pair.2')],
      fit: { mean: table('fit.mean'), std: table('fit.std'), layers: [1, 2, 3].map((i) => turned(`fit.w${i}`, `fit.b${i}`)) },
    };
  }
  function times({ w, b }, x) {
    const n = x.length, out = new Float32Array(w.length / n);
    for (let r = 0, at = 0; r < out.length; r++) {
      let sum = b ? b[r] : 0;
      for (let i = 0; i < n; i++) sum += w[at++] * x[i];
      out[r] = sum;
    }
    return out;
  }
  function norm({ w, b }, x) {
    let mean = 0, spread = 0;
    for (const v of x) mean += v / x.length;
    for (const v of x) spread += (v - mean) ** 2 / x.length;
    const by = 1 / Math.sqrt(spread + 1e-5);
    return x.map((v, i) => (v - mean) * by * w[i] + b[i]);
  }
  // The exact bell-curve form of GELU, as in PyTorch (error below 2e-7).
  function gelu(x) {
    const z = Math.abs(x) / Math.SQRT2, t = 1 / (1 + 0.5 * z);
    const tail = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
    return x >= 0 ? x * (1 - tail / 2) : x * tail / 2;
  }
  // Looks from one query at every allowed key, separately for each head.
  function attend(q, keys, values, allowed) {
    const out = new Float32Array(D);
    for (let h = 0; h < HEADS; h++) {
      const from = h * HEAD;
      let top = -Infinity;
      const score = keys.map((k, j) => {
        if (allowed && !allowed[j]) return -Infinity;
        let sum = 0;
        for (let i = from; i < from + HEAD; i++) sum += q[i] * k[i];
        sum /= Math.sqrt(HEAD);
        top = Math.max(top, sum);
        return sum;
      });
      let total = 0;
      const share = score.map((v) => { const e = Math.exp(v - top); total += e; return e; });
      share.forEach((e, j) => { if (e) for (let i = from; i < from + HEAD; i++) out[i] += e / total * values[j][i]; });
    }
    return out;
  }
  const plus = (x, y) => x.map((v, i) => v + y[i]);

  function encode(problem) {
    const { sites, dist, totals } = problem;
    let h = sites.map((s, i) => (i ? times(net.customer, [s.x / GRID, s.y / GRID, dist[0][i] / GRID, ...totals[i]]) : times(net.depot, [s.x / GRID, s.y / GRID])));
    for (const { n1, n2, qkv, out, up, down } of net.layers) {
      const all = h.map((x) => times(qkv, norm(n1, x))), k = all.map((x) => x.subarray(D, 2 * D)), v = all.map((x) => x.subarray(2 * D));
      h = h.map((x, i) => plus(x, times(out, attend(all[i], k, v))));
      h = h.map((x) => plus(x, times(down, times(up, norm(n2, x)).map(gelu))));
    }
    h = h.map((x) => norm(net.last, x));
    const mean = new Float32Array(D);
    h.forEach((x) => x.forEach((v, i) => { mean[i] += v / h.length; }));
    const all = h.map((x) => times(net.keys, x));
    return { nodes: h, mean, k: all.map((x) => x.subarray(0, D)), v: all.map((x) => x.subarray(D, 2 * D)), pointer: all.map((x) => x.subarray(2 * D)) };
  }
  // How likely a load is to fit, from its totals alone: one of the network's inputs. The packer decides.
  function mayFit(totals) {
    if (totals[0] > 0.80) return 0;
    let x = Float32Array.from(totals, (v, i) => (v - net.fit.mean[i]) / net.fit.std[i]);
    net.fit.layers.forEach((layer, i) => { x = times(layer, x); if (i < 2) x = x.map((v) => Math.max(v, 0)); });
    return 1 / (1 + Math.exp(-x[0]));
  }
  // The network's next stop for a plan.
  function choose(enc, s) {
    const { dist, totals } = s.problem, n = dist.length, loaded = s.count > 0 ? 1 : 0;
    const allowed = Array.from({ length: n }, (_, c) => canVisit(s, c));
    const input = new Float32Array(2 * D + TOTALS + 2);
    input.set(enc.nodes[s.at]);
    input.set(enc.mean, D);
    input.set(s.totals, 2 * D);
    input[2 * D + TOTALS] = loaded;
    input[2 * D + TOTALS + 1] = s.waiting / n;
    const context = times(net.context, input), query = plus(context, times(net.mix, attend(context, enc.k, enc.v, allowed)));
    let best = -1, top = -Infinity;
    for (let c = 0; c < n; c++) {
      if (!allowed[c]) continue;
      let score = 0;
      for (let i = 0; i < D; i++) score += query[i] * enc.pointer[c][i];
      const waiting = s.leftTotals[c], volume = waiting[0];
      const pair = [dist[s.at][c] / GRID, dist[0][c] / GRID, dist[0][s.at] / GRID, mayFit(addTotals(s.totals, waiting)), loaded, volume, volume / Math.max(totals[c][0], 1e-6), s.totals[0]];
      score = 10 * Math.tanh(score / Math.sqrt(D)) + times(net.pair[1], times(net.pair[0], pair).map(gelu))[0];
      if (score > top) { top = score; best = c; }
    }
    return best;
  }

  /* ---------- Clean-up: the same small improvements every method gets in the project's tests ---------- */

  function cleaner(problem) {
    const { dist, own, boxes, sites } = problem, known = new Map();
    const length = (route) => route.reduce((sum, s, i) => sum + dist[i ? route[i - 1].c : 0][s.c], route.length ? dist[route[route.length - 1].c][0] : 0);
    const total = (routes) => routes.reduce((sum, r) => sum + length(r), 0);
    const fits = (route) => {
      const ids = route.flatMap((s) => s.boxes), key = ids.join();
      if (!known.has(key)) known.set(key, Boolean(pack(loadOf(problem, ids))));
      return known.get(key);
    };
    const size = (ids) => ids.reduce((sum, b) => sum + boxes[b].v, 0);
    const free = (route) => TRUCK_VOLUME - route.reduce((sum, s) => sum + size(s.boxes), 0);
    const put = (route, at, stop) => [...route.slice(0, at), stop, ...route.slice(at)];

    function twoOpt(routes) {
      return routes.map((route) => {
        let best = length(route), improved = true;
        while (improved) {
          improved = false;
          for (let i = 0; i < route.length - 1; i++) {
            for (let j = i + 1; j < route.length; j++) {
              const other = [...route.slice(0, i), ...route.slice(i, j + 1).reverse(), ...route.slice(j + 1)], d = length(other);
              if (d < best - 1e-9 && fits(other)) { route = other; best = d; improved = true; }
            }
          }
        }
        return route;
      });
    }
    function some(route, c, ids, at) {
      const taken = [], refused = new Set();
      let room = free(route);
      for (const b of [...ids].sort((x, y) => boxes[y].v - boxes[x].v)) {
        const { l, w, h, v } = boxes[b], kind = `${l} ${w} ${h}`;
        if (refused.has(kind)) continue;
        if (v <= room && fits(put(route, at, { c, boxes: inOrder([...taken, b]) }))) { taken.push(b); room -= v; } else refused.add(kind);
      }
      return taken;
    }
    // Gives a customer's boxes to a few trucks, the emptiest first.
    function share(routes, c, group) {
      let left = own[c];
      if (group.reduce((sum, g) => sum + free(routes[g.i]), 0) < size(left)) return null;
      routes = [...routes];
      const trucks = [...group].sort((x, y) => free(routes[y.i]) - free(routes[x.i]));
      for (let n = 0; n < trucks.length; n++) {
        const { i, at } = trucks[n], r = routes[i];
        const taken = n < trucks.length - 1 ? some(r, c, left, at) : fits(put(r, at, { c, boxes: left })) ? left : [];
        if (!taken.length) return null;
        routes[i] = put(r, at, { c, boxes: inOrder(taken) });
        left = left.filter((b) => !taken.includes(b));
        if (!left.length) return routes;
      }
      return null;
    }
    // Takes one customer off its trucks and divides the boxes over up to three others, whenever that is shorter.
    function splitMove(routes) {
      let improved = true;
      while (improved) {
        improved = false;
        for (let c = 1; c < sites.length; c++) {
          const others = routes.map((r) => r.filter((s) => s.c !== c)).filter((r) => r.length);
          const saved = total(routes) - total(others), stop = { c, boxes: [] };
          const spots = others.map((r, i) => {
            const before = length(r);
            let best = null;
            for (let at = 0; at <= r.length; at++) { const cost = length(put(r, at, stop)) - before; if (!best || cost < best.cost) best = { cost, i, at }; }
            return best;
          });
          const groups = [];
          const grow = (from, group, cost) => {
            if (group.length && cost < saved - 1e-6) groups.push({ cost, group });
            if (group.length < 3) for (let i = from; i < spots.length; i++) grow(i + 1, [...group, spots[i]], cost + spots[i].cost);
          };
          grow(0, [], 0);
          groups.sort((x, y) => x.cost - y.cost || x.group.length - y.group.length);
          for (const { group } of groups) {
            const next = share(others, c, group);
            if (next && total(next) < total(routes) - 1e-9 && next.every(fits)) { routes = next; improved = true; break; }
          }
        }
      }
      return routes;
    }
    return { total, length, run: (routes) => twoOpt(splitMove(twoOpt(routes))) };
  }

  /* ---------- Solving ---------- */

  const breathe = () => new Promise((done) => setTimeout(done));
  let loading = null;
  // The trained numbers are about 2 MB, so they are only fetched when they are needed.
  function load(src) {
    loading ||= new Promise((done, failed) => {
      if (window.ROUTE_NETWORK) { done(); return; }
      document.head.append(Object.assign(document.createElement('script'), { src, onload: done, onerror: () => { loading = null; failed(new Error('The network could not be loaded')); } }));
    }).then(() => { if (!net) { unpack(window.ROUTE_NETWORK); window.ROUTE_NETWORK = null; } });
    return loading;
  }
  // Builds one plan from every customer as the first stop, keeps the shortest and tidies it.
  // It pauses often, so the page stays smooth. watch sees every finished plan; stopped ends it early.
  async function solve(problem, { watch, stopped = () => false } = {}) {
    let busy = 0, from = performance.now(), best = null;
    const pause = async () => { busy += performance.now() - from; await breathe(); from = performance.now(); };
    const enc = encode(problem);
    for (let first = 1; first < problem.sites.length; first++) {
      const s = step(start(problem), first);
      while (s.waiting) {
        step(s, choose(enc, s));
        if (performance.now() - from > 8) { await pause(); if (stopped()) return null; }
      }
      if (!best || s.distance < best.distance) best = s;
      watch?.(s, first);
    }
    await pause();
    if (stopped()) return null;
    const tidy = cleaner(problem), routes = tidy.run(best.trucks);
    busy += performance.now() - from;
    return { routes, distance: tidy.total(routes), raw: best.distance, ms: busy };
  }

  return { TRUCK, random, prepare, move, start, copy, step, part, canVisit, pack, loadOf, load, solve };
})();
if (typeof module !== 'undefined') module.exports = Routing;
