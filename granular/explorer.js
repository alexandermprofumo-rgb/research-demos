// Run explorer for the granular-temperature simulations.
// Data: data/index.json (the sets) and data/<set>.json (the runs of one set),
// written by extract_granular.py from the LAMMPS logs.

const GROUPS = [
  ['Grain friction', ['sweep_steady2d', 'sweep_steady3d']],
  ['Grains and contacts', ['sweep_lev_E', 'sweep_lev_E3d', 'sweep_lev_P', 'sweep_lev_kt', 'sweep_restit']],
  ['Box size', ['sweep_size2d']],
  ['Shear rate', ['sweep_iscan2', 'sweep_iscan3d', 'sweep_iscan_stiff', 'sweep_iscan_stiff_E1e4',
                  'sweep_iscan_stiff_E1e7', 'sweep_iscan3d_stiff', 'sweep_tracker']],
  ['Method validation', ['sweep_lev_td', 'sweep_nothermo2', 'sweep_velprof']],
];

// What each set decides, from the paper's table of scans.
const DECIDES = {
  sweep_steady2d: 'Dependence of the exponent n on grain friction.',
  sweep_steady3d: 'Dependence of n on grain friction in three dimensions.',
  sweep_lev_E: 'Dependence of n on grain stiffness at fixed pressure (P = 10).',
  sweep_lev_E3d: 'Dependence of n on grain stiffness in three dimensions.',
  sweep_lev_P: 'Dependence on the stiffness ratio E/P, varied through pressure at fixed elastic modulus. Other dimensionless parameters are held constant.',
  sweep_lev_kt: 'Effect of the tangential contact law at fixed normal stiffness.',
  sweep_restit: 'Effect of collisional energy dissipation.',
  sweep_size2d: 'Sensitivity to simulation system size.',
  sweep_iscan2: 'Test of separability between granular temperature Θ and inertial number I.',
  sweep_iscan3d: 'Test of separability in three dimensions.',
  sweep_iscan_stiff: 'Shear-rate dependence at 10× the reference grain stiffness.',
  sweep_iscan_stiff_E1e4: 'Shear-rate dependence at 0.1× the reference grain stiffness.',
  sweep_iscan_stiff_E1e7: 'Shear-rate dependence at 100× the reference grain stiffness.',
  sweep_iscan3d_stiff: 'Shear-rate dependence in three dimensions.',
  sweep_tracker: 'Contact duration measurements across grain stiffnesses.',
  sweep_lev_td: 'Sensitivity to thermostat coupling time, with all other parameters held fixed.',
  sweep_nothermo2: 'Control simulations without a thermostat, allowing granular temperature to emerge from the flow itself.',
  sweep_velprof: 'Velocity profile measurements to assess the assumption of linear shear used in calculating Θ.',
};

// The parameter each set changes, used for color. Second entry: a parameter to filter by.
const KEYS = {
  sweep_steady2d: ['mu'], sweep_steady3d: ['mu'],
  sweep_lev_E: ['E', 'mu'], sweep_lev_E3d: ['E', 'mu'], sweep_lev_P: ['P', 'mu'],
  sweep_lev_kt: ['k', 'mu'], sweep_restit: ['e', 'mu'], sweep_size2d: ['N', 'mu'],
  sweep_iscan2: ['g', 'mu'], sweep_iscan3d: ['g', 'mu'], sweep_iscan_stiff: ['g', 'mu'],
  sweep_iscan_stiff_E1e4: ['g'], sweep_iscan_stiff_E1e7: ['g'], sweep_iscan3d_stiff: ['g'],
  sweep_tracker: ['E', 'g'], sweep_lev_td: ['td', 'mu'], sweep_nothermo2: ['mu', 'g'],
  sweep_velprof: ['mu'],
};

const NAMES = {
  mu: 'grain friction μ<sub>g</sub>', E: 'modulus E', P: 'pressure P', k: 'tangential stiffness k<sub>t</sub>',
  e: 'restitution e', N: 'grain count N', g: 'shear rate γ̇', td: 'bath time t<sub>damp</sub>',
  Ttarget: 'target temperature', s: 'packing',
};
const PLAIN = { mu: 'μg', E: 'E', P: 'P', k: 'kt', e: 'e', N: 'N', g: 'γ̇', td: 't_damp' };

// Okabe-Ito for up to 7 values, a sequential scale beyond that.
const OI = ['#0072B2', '#D55E00', '#009E73', '#CC79A7', '#E69F00', '#56B4E9', '#000000'];
const SEQ = ['#3b0f70', '#5a1a85', '#7b2382', '#9c2e7e', '#bc3978', '#da4b6b', '#ee6a5c',
             '#f88c55', '#fdae5c', '#fdcf73', '#fbed91'];

const $ = (id) => document.getElementById(id);
const cache = {};
let index = [], current = null, hidden = new Set(), filterVal = 'all', selected = null;

function fmt(v) {
  if (typeof v !== 'number') return String(v);
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e4 || a < 1e-3) {
    const e = Math.floor(Math.log10(a)), m = v / 10 ** e;
    const ms = Math.abs(m - 1) < 1e-9 ? '' : (+m.toPrecision(3)) + '×';
    return `${ms}10<sup>${e}</sup>`;
  }
  return String(+v.toPrecision(4));
}
const fmtPlain = (v) => fmt(v).replace(/<sup>(-?\d+)<\/sup>/, '^$1');

function colorsFor(values) {
  if (values.length <= OI.length) return values.map((_, i) => OI[i]);
  return values.map((_, i) => SEQ[Math.round(i * (SEQ.length - 1) / (values.length - 1))]);
}

async function init() {
  index = await (await fetch('data/index.json')).json();
  const byId = Object.fromEntries(index.map((s) => [s.set, s]));
  const nav = $('sets');
  for (const [name, ids] of GROUPS) {
    const g = document.createElement('div');
    g.className = 'group';
    g.innerHTML = `<span class="group-name">${name}</span>`;
    for (const id of ids) {
      const s = byId[id];
      if (!s) continue;
      const b = document.createElement('button');
      b.dataset.set = id;
      b.setAttribute('aria-pressed', 'false');
      b.innerHTML = `${s.label}<span class="n">${s.runs}</span>`;
      b.onclick = () => select(id);
      g.appendChild(b);
    }
    nav.appendChild(g);
  }
  const fromHash = decodeURIComponent(location.hash.slice(1));
  select(byId[fromHash] ? fromHash : 'sweep_steady2d');
}

async function select(id) {
  document.querySelectorAll('nav#sets button').forEach((b) =>
    b.setAttribute('aria-pressed', String(b.dataset.set === id)));
  history.replaceState(null, '', '#' + id);
  if (!cache[id]) cache[id] = await (await fetch(`data/${id}.json`)).json();
  current = cache[id];
  hidden = new Set();
  filterVal = 'all';
  selected = null;
  $('run').hidden = true;
  describe(id);
  controls(id);
  // Open one run straight away (the middle temperature of the first packing), so the sketch
  // and time series are on screen without a click.
  const pool = current.runs.filter((r) => r.steady && (r.p.s === 1 || r.p.s === undefined));
  const byT = [...pool].sort((a, b) => a.steady.Theta - b.steady.Theta);
  const first = byT[Math.floor(byT.length / 2)];
  if (first) selected = first.run;
  draw();
  if (first) showRun(first, false);
}

function describe(id) {
  const meta = index.find((s) => s.set === id);
  const vals = meta.values;
  const parts = Object.keys(vals)
    .filter((k) => !['s', 'T', 'Ttarget', 'thermostat'].includes(k) && NAMES[k])
    .map((k) => `${NAMES[k]} ${vals[k].length > 1 ? vals[k].map(fmt).join(', ') : fmt(vals[k][0])}`);
  const temps = vals.Ttarget ? `${vals.Ttarget.length} target temperatures from ${fmt(vals.Ttarget[0])} to ${fmt(vals.Ttarget[vals.Ttarget.length - 1])}` : 'no thermostat';
  const packs = vals.s ? `${vals.s.length} packing${vals.s.length > 1 ? 's' : ''}` : '';
  const extra = meta.logs > meta.runs ? ` (${meta.logs - meta.runs} incomplete runs)` : '';
  $('set-info').innerHTML =
    `<p><strong>${meta.label}</strong>, ${meta.runs} simulations${extra}. ${DECIDES[id] || ''}</p>`;
}

function controls(id) {
  const [, fkey] = KEYS[id] || [];
  const el = $('controls');
  el.innerHTML = '';
  if (!fkey) return;
  const vals = [...new Set(current.runs.map((r) => r.p[fkey]).filter((v) => v !== undefined))].sort((a, b) => a - b);
  if (vals.length < 2) return;
  const lab = document.createElement('label');
  lab.innerHTML = `Show ${NAMES[fkey]}: `;
  const sel = document.createElement('select');
  sel.innerHTML = `<option value="all">all</option>` + vals.map((v) => `<option value="${v}">${fmtPlain(v)}</option>`).join('');
  sel.onchange = () => { filterVal = sel.value; draw(); };
  lab.appendChild(sel);
  el.appendChild(lab);
}

// ---- plotting helpers ----

function logTicks(lo, hi) {
  const out = [];
  for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++)
    for (const m of [1, 2, 5]) {
      const v = m * 10 ** e;
      if (v >= lo * 0.999 && v <= hi * 1.001) out.push(v);
    }
  return out;
}
function linTicks(lo, hi, n = 5) {
  const step0 = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) || step0;
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-12; v += step) out.push(+v.toPrecision(10));
  return out;
}
function el(tag, attrs, parent) {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
}
function tickLabel(v, log) {
  if (!log) return String(+v.toPrecision(4));
  const e = Math.floor(Math.log10(v) + 1e-9), m = Math.round(v / 10 ** e);
  return m === 1 ? `1e${e}` : `${m}e${e}`;
}

function frame(svg, W, H, M, xr, yr, xlog, ylog, xlab, ylab) {
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = '';
  const fx = xlog ? (v) => M.l + (Math.log(v / xr[0]) / Math.log(xr[1] / xr[0])) * (W - M.l - M.r)
                  : (v) => M.l + ((v - xr[0]) / (xr[1] - xr[0])) * (W - M.l - M.r);
  const fy = ylog ? (v) => H - M.b - (Math.log(v / yr[0]) / Math.log(yr[1] / yr[0])) * (H - M.t - M.b)
                  : (v) => H - M.b - ((v - yr[0]) / (yr[1] - yr[0])) * (H - M.t - M.b);
  const grid = el('g', { class: 'grid' }, svg), axis = el('g', { class: 'axis' }, svg);
  const xt = xlog ? logTicks(...xr) : linTicks(...xr), yt = ylog ? logTicks(...yr) : linTicks(...yr);
  for (const v of xt) {
    el('line', { x1: fx(v), x2: fx(v), y1: M.t, y2: H - M.b }, grid);
    el('text', { x: fx(v), y: H - M.b + 16, 'text-anchor': 'middle' }, axis).textContent = tickLabel(v, xlog);
  }
  for (const v of yt) {
    el('line', { x1: M.l, x2: W - M.r, y1: fy(v), y2: fy(v) }, grid);
    el('text', { x: M.l - 6, y: fy(v) + 4, 'text-anchor': 'end' }, axis).textContent = tickLabel(v, ylog);
  }
  el('rect', { x: M.l, y: M.t, width: W - M.l - M.r, height: H - M.t - M.b, fill: 'none', stroke: '#888' }, axis);
  const xl = el('text', { x: (M.l + W - M.r) / 2, y: H - 6, 'text-anchor': 'middle' }, axis);
  xl.innerHTML = xlab;
  const yl = el('text', { transform: `translate(14 ${(M.t + H - M.b) / 2}) rotate(-90)`, 'text-anchor': 'middle' }, axis);
  yl.innerHTML = ylab;
  return { fx, fy };
}

function range(vals, log, pad = 0.06) {
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (log) {
    const a = Math.log(lo), b = Math.log(hi), d = (b - a || 1) * pad;
    return [Math.exp(a - d), Math.exp(b + d)];
  }
  const d = (hi - lo || Math.abs(hi) || 1) * pad;
  return [lo - d, hi + d];
}

// ---- the scatter of one set ----

function draw() {
  const id = current.set, [ckey, fkey] = KEYS[id];
  const runs = current.runs.filter((r) => r.steady && r.steady.Theta > 0 && r.steady.mu > 0 &&
    (filterVal === 'all' || String(r.p[fkey]) === filterVal));
  const values = [...new Set(current.runs.map((r) => r.p[ckey]))].sort((a, b) => a - b);
  const colors = colorsFor(values), colorOf = (v) => colors[values.indexOf(v)];
  const shown = runs.filter((r) => !hidden.has(r.p[ckey]));
  const svg = $('scatter');
  const all = current.runs.filter((r) => r.steady && r.steady.Theta > 0 && r.steady.mu > 0);
  const xr = range(all.map((r) => r.steady.Theta), true), yr = range(all.map((r) => r.steady.mu), true);
  const { fx, fy } = frame(svg, 640, 430, { l: 58, r: 12, t: 12, b: 44 }, xr, yr, true, true,
    'granular temperature Θ', 'effective friction μ<tspan baseline-shift="sub" font-size="9">eff</tspan>');
  for (const r of shown) {
    const c = el('circle', { class: 'dot', cx: fx(r.steady.Theta), cy: fy(r.steady.mu), r: 3.8,
      fill: colorOf(r.p[ckey]), 'fill-opacity': 0.85 }, svg);
    if (selected === r.run) c.classList.add('sel');
    c.addEventListener('mouseenter', () => tip(r, ckey));
    c.addEventListener('mouseleave', () => { $('tip').textContent = 'Hover over a dot for its values.'; });
    c.addEventListener('click', () => { selected = r.run; draw(); showRun(r); });
  }
  legend(ckey, values, colors);
  runList(runs, ckey);
}

function runList(runs, ckey) {
  const keys = ['run', ...new Set(runs.flatMap((r) => Object.keys(r.p)).values())]
    .filter((k) => k === 'run' || (NAMES[k] && k !== 'T'));
  const cols = [...keys, 'Θ', 'μeff', 'I', 'Z'];
  const HEAD = { run: 'log file', mu: 'grain friction μ<sub>g</sub>', s: 'packing', g: 'shear rate γ̇',
    Ttarget: 'target Θ', E: 'modulus E', P: 'pressure P', k: 'tangential stiffness k<sub>t</sub>', e: 'restitution e',
    N: 'grains N', td: 'bath time t<sub>damp</sub>', 'Θ': 'measured Θ', 'μeff': 'effective friction μ<sub>eff</sub>',
    I: 'inertial number I', Z: 'Coordination number Z (contacts per grain)' };
  $('runlist-head').innerHTML = cols.map((k) => `<th>${HEAD[k] || k}</th>`).join('');
  const sorted = [...runs].sort((a, b) => (a.p[ckey] - b.p[ckey]) || ((a.p.Ttarget || 0) - (b.p.Ttarget || 0)) || (a.p.s - b.p.s));
  $('runlist-body').innerHTML = sorted.map((r) => {
    const cells = keys.map((k) => k === 'run' ? `<td><button>${r.run}</button></td>` : `<td>${r.p[k] !== undefined ? fmt(r.p[k]) : ''}</td>`);
    const st = r.steady || {};
    cells.push(...['Theta', 'mu', 'I', 'Z'].map((k) => `<td>${st[k] !== undefined ? fmt(st[k]) : ''}</td>`));
    return `<tr data-run="${r.run}"${selected === r.run ? ' class="sel"' : ''}>${cells.join('')}</tr>`;
  }).join('');
  $('runlist-body').querySelectorAll('tr').forEach((tr) => {
    tr.onclick = () => {
      const r = current.runs.find((x) => x.run === tr.dataset.run);
      selected = r.run; draw(); showRun(r);
    };
  });
}

function tip(r, ckey) {
  const t = $('tip');
  t.innerHTML = `${r.run}: ${NAMES[ckey]} = ${fmt(r.p[ckey])}, Θ = ${fmt(r.steady.Theta)}, ` +
    `μ<sub>eff</sub> = ${fmt(r.steady.mu)}, I = ${fmt(r.steady.I)}. Click for its time series.`;
}

function legend(ckey, values, colors) {
  const L = $('legend');
  L.innerHTML = `<div class="title">${NAMES[ckey]}</div>`;
  values.forEach((v, i) => {
    const b = document.createElement('button');
    b.className = hidden.has(v) ? 'off' : '';
    b.innerHTML = `<span class="sw" style="background:${colors[i]}"></span>${fmt(v)}`;
    b.onclick = () => { hidden.has(v) ? hidden.delete(v) : hidden.add(v); draw(); };
    L.appendChild(b);
  });
  const h = document.createElement('div');
  h.className = 'hint';
  h.textContent = 'Click a variable to toggle its visibility.';
  L.appendChild(h);
}

// ---- one run ----

function showRun(r, scroll = true) {
  $('run').hidden = false;
  $('run-title').textContent = 'log.' + r.run;
  const s = r.steady;
  runTable(r);
  picture(r);
  series($('ts-mu'), r, 'mu', 'μ<tspan baseline-shift="sub" font-size="9">eff</tspan>', s.mu);
  series($('ts-theta'), r, 'Theta', 'Θ', s.Theta);
  series($('ts-z'), r, 'Z', 'coordination number Z', s.Z);
  profile(r);
  if (scroll) $('run').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function series(svg, r, key, label, avg) {
  const xs = [], ys = [];
  let meas = null, avgFrom = null;
  for (const b of r.series) {
    if (!b[key]) continue;
    if (b.measure && meas === null) meas = b.step[0];
    if (b.avg_from_step) avgFrom = b.avg_from_step;
    b.step.forEach((st, i) => { xs.push(st); ys.push(b[key][i]); });
  }
  if (!xs.length) { svg.innerHTML = ''; return; }
  // Every run ends at a total strain of one, so strain is the step over the last step.
  const last = xs[xs.length - 1];
  for (let i = 0; i < xs.length; i++) xs[i] /= last;
  if (meas !== null) meas /= last;
  if (avgFrom !== null) avgFrom /= last;
  // The first rows of a run are still settling and can be orders of magnitude off;
  // the y range is set from the second half of the first stage onward.
  const steady = ys.filter((_, i) => xs[i] >= 0.25);
  const yr = range(steady.length ? steady : ys, false, 0.12), xr = [xs[0], xs[xs.length - 1]];
  const { fx, fy } = frame(svg, 360, 220, { l: 58, r: 10, t: 10, b: 40 }, xr, yr, false, false, 'strain', label);
  if (meas !== null) el('rect', { x: fx(meas), y: 10, width: fx(xr[1]) - fx(meas), height: 170, fill: '#000', 'fill-opacity': 0.05 }, svg);
  if (avgFrom !== null) el('rect', { x: fx(avgFrom), y: 10, width: fx(xr[1]) - fx(avgFrom), height: 170, fill: '#000', 'fill-opacity': 0.06 }, svg);
  const pts = xs.map((x, i) => [fx(x), fy(Math.min(Math.max(ys[i], yr[0]), yr[1]))]);
  el('polyline', { points: pts.map((p) => p.join(',')).join(' '), fill: 'none', stroke: '#0072B2', 'stroke-width': 1.4 }, svg);
  if (avg !== undefined && avgFrom !== null)
    el('line', { x1: fx(avgFrom), x2: fx(xr[1]), y1: fy(avg), y2: fy(avg), stroke: '#D55E00', 'stroke-width': 1.5 }, svg);
}

let profiles = null;
async function profile(r) {
  const svg = $('profile'), wrap = $('profile-wrap');
  if (current.set !== 'sweep_velprof') { wrap.hidden = true; return; }
  if (!profiles) profiles = await (await fetch('data/velprof_profiles.json')).json();
  const pr = profiles.find((q) => q.run === r.run);
  if (!pr) { wrap.hidden = true; return; }
  wrap.hidden = false;
  const xr = range(pr.vx, false, 0.08), yr = range(pr.y, false, 0.04);
  const { fx, fy } = frame(svg, 420, 300, { l: 58, r: 12, t: 12, b: 42 }, xr, yr, false, false,
    'mean velocity v<tspan baseline-shift="sub" font-size="9">x</tspan>', 'height y');
  // straight line through the end points: what a uniform shear would give
  const n = pr.y.length;
  el('line', { x1: fx(pr.vx[0]), y1: fy(pr.y[0]), x2: fx(pr.vx[n - 1]), y2: fy(pr.y[n - 1]), stroke: '#999', 'stroke-dasharray': '4 3' }, svg);
  el('polyline', { points: pr.vx.map((v, i) => `${fx(v)},${fy(pr.y[i])}`).join(' '), fill: 'none', stroke: '#0072B2', 'stroke-width': 1.6 }, svg);
  pr.vx.forEach((v, i) => el('circle', { cx: fx(v), cy: fy(pr.y[i]), r: 2.6, fill: '#0072B2' }, svg));
  el('text', { x: 66, y: 28 }, svg).textContent = 'measured (blue), uniform shear (dashed)';
}

init();


// ---- the settings table and the sketch of one run ----

// Baseline of the paper's Table I, shown for settings a run does not change.
const BASE = { E: 1e5, P: 10, e: 0.5, N: 4000 };
const THREE_D = new Set(['sweep_steady3d', 'sweep_lev_E3d', 'sweep_iscan3d', 'sweep_iscan3d_stiff']);
const ROW = { mu: 'grain friction μ<sub>g</sub>', g: 'shear rate γ̇', P: 'pressure P', Ttarget: 'target temperature Θ',
  E: 'modulus E', k: 'tangential stiffness k<sub>t</sub>', e: 'restitution e', N: 'grains N',
  td: 'Thermostat coupling time t<sub>damp</sub>', s: 'packing' };

function runTable(r) {
  const varied = (KEYS[current.set] || [])[0];
  const rows = ['<tr class="head"><td colspan="2">settings</td></tr>'];
  for (const k of ['mu', 'g', 'P', 'Ttarget', 'E', 'k', 'e', 'N', 'td', 's']) {
    let v = r.p[k], base = false;
    if (v === undefined && k === 'Ttarget' && r.p.thermostat === 'off') { rows.push(`<tr${varied === k ? ' class="varied"' : ''}><td>${ROW[k]}</td><td>none, thermostat off</td></tr>`); continue; }
    if (v === undefined && BASE[k] !== undefined) { v = BASE[k]; base = true; }
    if (v === undefined) continue;
    rows.push(`<tr${varied === k ? ' class="varied"' : ''}><td>${ROW[k]}</td><td>${fmt(v)}${base ? ' <span style="color:#999">(baseline)</span>' : ''}</td></tr>`);
  }
  const st = r.steady;
  rows.push('<tr class="head"><td colspan="2">measured, averaged over the window</td></tr>');
  rows.push(`<tr><td>effective friction μ<sub>eff</sub></td><td>${fmt(st.mu)}</td></tr>`);
  rows.push(`<tr><td>granular temperature Θ</td><td>${fmt(st.Theta)}</td></tr>`);
  rows.push(`<tr><td>inertial number I</td><td>${fmt(st.I)}</td></tr>`);
  if (st.Z !== undefined) rows.push(`<tr><td>contacts per grain Z</td><td>${fmt(st.Z)}</td></tr>`);
  if (st.Pm !== undefined) rows.push(`<tr><td>pressure</td><td>${fmt(st.Pm)}</td></tr>`);
  $('run-table').innerHTML = rows.join('');
}

let packing = null;
function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }
// position of a value within a range, on a log scale, clipped to [0, 1]
function logPos(v, lo, hi) { return Math.min(1, Math.max(0, Math.log(v / lo) / Math.log(hi / lo))); }

async function picture(r) {
  const svg = $('picture'), note = $('picture-note');
  if (THREE_D.has(current.set)) {
    $('picture-wrap').hidden = true;
    note.textContent = 'Simulation schematic available for 2D runs only.';
    return;
  }
  $('picture-wrap').hidden = false;
  if (!packing) packing = await (await fetch('data/packing_window.json')).json();
  const W = packing.win, varied = (KEYS[current.set] || [])[0];
  const col = (k, base) => (varied === k ? '#D55E00' : base);
  svg.innerHTML = '';
  const mu = r.p.mu ?? 0;
  const shade = Math.round(228 - 70 * Math.min(1, mu));   // rougher grains drawn darker
  const fill = `rgb(${shade - 20},${shade},${Math.min(255, shade + 25)})`;
  for (const [x, y, rad] of packing.grains)
    el('circle', { cx: x, cy: W - y, r: rad, fill, stroke: '#5b7fa6', 'stroke-width': 0.08 }, svg);
  el('rect', { x: 0, y: 0, width: W, height: W, fill: 'none', stroke: '#2b2b2b', 'stroke-width': 0.15 }, svg);
  const defs = el('defs', {}, svg);
  for (const [id, c] of [['ak', '#2b2b2b'], ['ag', '#4a7d52'], ['ar', '#c0504d'], ['ao', '#D55E00']]) {
    const m = el('marker', { id, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 4, markerHeight: 4, orient: 'auto-start-reverse' }, defs);
    el('path', { d: 'M0,0 L10,5 L0,10 z', fill: c }, m);
  }
  const arrow = (x1, y1, x2, y2, c, w = 0.28) => el('line', { x1, y1, x2, y2, stroke: c, 'stroke-width': w,
    'marker-end': `url(#${{ '#2b2b2b': 'ak', '#4a7d52': 'ag', '#c0504d': 'ar', '#D55E00': 'ao' }[c]})` }, svg);
  // shear at the top and bottom boundaries
  const g = r.p.g ?? 1e-3, sl = 4 + 6 * logPos(g, 1e-4, 3.2e-3), ck = col('g', '#2b2b2b');
  arrow(W / 2 - sl, -1.6, W / 2 + sl, -1.6, ck);
  arrow(W / 2 + sl, W + 1.6, W / 2 - sl, W + 1.6, ck);
  // the barostat holds P along the gradient (vertical) direction
  const P = r.p.P ?? 10, pl = 2 + 4 * logPos(P, 4, 60), cg = col('P', '#4a7d52');
  for (const x of [-2.2, W + 2.2]) { arrow(x, W / 2 - 2 - pl, x, W / 2 - 2, cg); arrow(x, W / 2 + 2 + pl, x, W / 2 + 2, cg); }
  // random kicks from the bath on a tenth of the grains
  const T = r.p.Ttarget, cr = col('Ttarget', '#c0504d');
  if (T !== undefined) {
    const rand = rng(7), kl = 0.5 + 1.4 * logPos(T, 2e-4, 0.2);
    packing.grains.forEach(([x, y]) => {
      if (rand() > 0.1) return;
      const a = rand() * 2 * Math.PI;
      arrow(x, W - y, x + kl * Math.cos(a), W - y - kl * Math.sin(a), cr, 0.16);
    });
  }
  const label = (x, y, txt, c, anchor = 'middle', rot = 0) => {
    const t = el('text', { x, y, 'text-anchor': anchor, style: `font-size:1.25px;fill:${c}`,
      transform: rot ? `rotate(${rot} ${x} ${y})` : '' }, svg);
    t.innerHTML = txt.replace(/\^(-?\d+)/, '<tspan baseline-shift="super" style="font-size:0.85px">$1</tspan>');
  };
  label(W / 2, -3.2, `shear rate γ̇ = ${fmtPlain(g)}`, ck);
  label(W + 4.6, W / 2, `pressure P = ${fmtPlain(P)}`, cg, 'middle', 90);
  label(0, W + 4, T !== undefined ? `arrows represent bath kicks, target Θ = ${fmtPlain(T)}` : 'Thermostat disabled', cr, 'start');
  label(0, W + 5.6, `grain friction μ<tspan font-size="0.8" baseline-shift="sub">g</tspan> = ${fmtPlain(mu)}`, col('mu', '#5b7fa6'), 'start');
  note.innerHTML = 'Simulation schematic using a portion of the initial packing. Arrow lengths and grain shading represent simulation parameters on logarithmic scales. The parameter being varied is tagged in orange.';
}
