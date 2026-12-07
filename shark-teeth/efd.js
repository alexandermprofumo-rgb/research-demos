// Elliptic Fourier coefficients of a traced outline, as in shark_teeth.efd.compute_efd_raw
// (Kuhl and Giardina 1982), and the outline rebuilt from the first n harmonics.

const NS = 'http://www.w3.org/2000/svg';
const MAXN = 40;

function efd(contour, nh) {
  const K = contour.length;
  const x = contour.map((p) => p[0]).concat([contour[0][0]]);
  const y = contour.map((p) => p[1]).concat([contour[0][1]]);
  const dx = [], dy = [], dt = [], t = [0];
  for (let i = 0; i < K; i++) {
    dx.push(x[i + 1] - x[i]);
    dy.push(y[i + 1] - y[i]);
    let d = Math.hypot(dx[i], dy[i]);
    if (d === 0) d = 1e-10;
    dt.push(d);
    t.push(t[i] + d);
  }
  const T = t[K];
  const out = [];
  for (let n = 1; n <= nh; n++) {
    const f = T / (2 * n * n * Math.PI * Math.PI);
    let a = 0, b = 0, c = 0, d = 0;
    for (let i = 0; i < K; i++) {
      const p0 = (2 * Math.PI * n * t[i]) / T, p1 = (2 * Math.PI * n * t[i + 1]) / T;
      const cd = Math.cos(p1) - Math.cos(p0), sd = Math.sin(p1) - Math.sin(p0);
      a += cd * dx[i] / dt[i];
      b += sd * dx[i] / dt[i];
      c += cd * dy[i] / dt[i];
      d += sd * dy[i] / dt[i];
    }
    out.push([f * a, f * b, f * c, f * d]);
  }
  return out;
}

function rebuild(coef, n, cx, cy, pts = 400) {
  const out = [];
  for (let j = 0; j < pts; j++) {
    const s = j / pts;
    let X = cx, Y = cy;
    for (let k = 0; k < n; k++) {
      const ang = 2 * Math.PI * (k + 1) * s;
      X += coef[k][0] * Math.cos(ang) + coef[k][1] * Math.sin(ang);
      Y += coef[k][2] * Math.cos(ang) + coef[k][3] * Math.sin(ang);
    }
    out.push([X, Y]);
  }
  return out;
}

// average distance from each traced point to the nearest point of the reconstruction
function meanDistance(contour, rec) {
  let total = 0;
  for (const [px, py] of contour) {
    let best = Infinity;
    for (const [qx, qy] of rec) {
      const d = (px - qx) ** 2 + (py - qy) ** 2;
      if (d < best) best = d;
    }
    total += Math.sqrt(best);
  }
  return total / contour.length;
}

function node(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}

async function main() {
  const data = await (await fetch('tooth.json')).json();
  const contour = data.contour;
  const coef = efd(contour, MAXN);

  // check against the pipeline's own Python output
  let worst = 0;
  coef.forEach((row, i) => row.forEach((v, j) => {
    const ref = data.python_coefficients_40[i][j];
    worst = Math.max(worst, Math.abs(v - ref) / Math.max(1, Math.abs(ref)));
  }));
  window.efdCheck = worst;

  const cx = contour.reduce((s, p) => s + p[0], 0) / contour.length;
  const cy = contour.reduce((s, p) => s + p[1], 0) / contour.length;
  const errs = [];
  for (let n = 1; n <= MAXN; n++) errs.push(meanDistance(contour, rebuild(coef, n, cx, cy, 600)));

  const svg = document.getElementById('tooth');
  node('polygon', { points: data.polygon.map((p) => p.join(',')).join(' '), fill: '#ececec' }, svg);
  node('polygon', { points: contour.map((p) => p.join(',')).join(' '), fill: 'none', stroke: '#9a9a9a', 'stroke-width': 2.2 }, svg);
  const recLine = node('polygon', { fill: 'none', stroke: '#0072B2', 'stroke-width': 1.8 }, svg);

  // error against harmonics
  const ep = document.getElementById('errplot');
  const M = { l: 40, r: 8, t: 8, b: 34 }, W = 300, H = 170;
  const emax = Math.max(...errs), fx = (n) => M.l + ((n - 1) / (MAXN - 1)) * (W - M.l - M.r);
  const fy = (e) => H - M.b - (Math.log(e) - Math.log(0.1)) / (Math.log(emax * 1.2) - Math.log(0.1)) * (H - M.t - M.b);
  node('rect', { x: M.l, y: M.t, width: W - M.l - M.r, height: H - M.t - M.b, fill: 'none', stroke: '#888' }, ep);
  for (const v of [0.1, 1, 10]) if (v < emax * 1.2) {
    node('line', { x1: M.l, x2: W - M.r, y1: fy(v), y2: fy(v), stroke: '#eee' }, ep);
    node('text', { x: M.l - 4, y: fy(v) + 4, 'text-anchor': 'end' }, ep).textContent = v;
  }
  for (const n of [1, 10, 20, 30, 40]) node('text', { x: fx(n), y: H - M.b + 14, 'text-anchor': 'middle' }, ep).textContent = n;
  node('text', { x: (M.l + W - M.r) / 2, y: H - 4, 'text-anchor': 'middle' }, ep).textContent = 'harmonics';
  node('text', { transform: `translate(11 ${(M.t + H - M.b) / 2}) rotate(-90)`, 'text-anchor': 'middle' }, ep).textContent = 'error (px)';
  node('polyline', { points: errs.map((e, i) => `${fx(i + 1)},${fy(e)}`).join(' '), fill: 'none', stroke: '#0072B2', 'stroke-width': 1.5 }, ep);
  const marker = node('circle', { r: 4, fill: '#D55E00' }, ep);

  const slider = document.getElementById('n');
  function update() {
    const n = +slider.value;
    document.getElementById('nval').textContent = n;
    recLine.setAttribute('points', rebuild(coef, n, cx, cy).map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' '));
    document.getElementById('err').textContent =
      `Average distance from the traced outline to the reconstruction: ${errs[n - 1].toFixed(2)} pixels.`;
    marker.setAttribute('cx', fx(n));
    marker.setAttribute('cy', fy(errs[n - 1]));
    document.querySelector('#coef tbody').innerHTML = coef.slice(0, Math.min(n, 6)).map((r, i) =>
      `<tr><td>${i + 1}</td>${r.map((v) => `<td>${v.toFixed(2)}</td>`).join('')}</tr>`).join('') +
      (n > 6 ? `<tr><td colspan="5" style="text-align:left;color:#777">and ${n - 6} more rows</td></tr>` : '');
  }
  slider.addEventListener('input', update);
  update();
  drawSteps(data, coef);
}

main();

// ---- the pipeline's steps, drawn with the same made-up tooth ----
const STEPS = [
  ['Find', 'tooth figures and captions in the paper\'s PDF'],
  ['Crop', 'one tooth out of a plate of several'],
  ['Orient', 'turn it crown-up along its long axis'],
  ['Trace', 'the outline from the cropped image'],
  ['Fit', 'elliptic Fourier coefficients (shown below)'],
  ['Review', 'a person approves, edits or rejects it'],
  ['Save', 'the coefficients in a SHAPE .nef file'],
];

function drawSteps(data, coef) {
  const wrap = document.getElementById('steps');
  if (!wrap) return;
  const poly = data.polygon, cx = 200, cy = 180;
  // the tooth moved to (x, y), scaled by k and turned by deg
  const tooth = (pts, x, y, k, deg = 0) => {
    const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
    return pts.map(([px, py]) => {
      const dx = (px - cx) * k, dy = (py - cy) * k;
      return `${(x + dx * c - dy * s).toFixed(1)},${(y + dx * s + dy * c).toFixed(1)}`;
    }).join(' ');
  };
  const contour = data.contour.filter((_, i) => i % 5 === 0);
  wrap.innerHTML = STEPS.map(([b, t], i) =>
    `<figure${i === 4 ? ' class="here"' : ''}><svg viewBox="0 0 100 100" role="img" aria-label="${b}"></svg>` +
    `<figcaption><b>${i + 1}. ${b}</b> ${t}</figcaption></figure>`).join('');
  const svgs = wrap.querySelectorAll('svg');
  const ink = '#555', soft = '#d6d6d6';

  // 1. a page: text lines, a plate of three teeth, a caption
  let g = svgs[0];
  node('rect', { x: 22, y: 8, width: 56, height: 84, fill: '#fff', stroke: '#999' }, g);
  for (const y of [15, 19, 23]) node('line', { x1: 28, x2: 72, y1: y, y2: y, stroke: soft, 'stroke-width': 1.6 }, g);
  node('rect', { x: 28, y: 29, width: 44, height: 30, fill: '#f4f4f4', stroke: '#bbb', 'stroke-width': 0.6 }, g);
  [[36, 44, 0.042, -12], [50, 44, 0.038, 4], [64, 44.5, 0.04, 15]].forEach(([x, y, k, d]) =>
    node('polygon', { points: tooth(poly, x, y, k, d), fill: '#9a9a9a' }, g));
  node('line', { x1: 28, x2: 60, y1: 64, y2: 64, stroke: '#0072B2', 'stroke-width': 1.6 }, g);
  for (const y of [70, 74, 78, 82]) node('line', { x1: 28, x2: 72, y1: y, y2: y, stroke: soft, 'stroke-width': 1.6 }, g);

  // 2. the plate, with a crop box around one tooth
  g = svgs[1];
  node('rect', { x: 8, y: 22, width: 84, height: 56, fill: '#f4f4f4', stroke: '#bbb', 'stroke-width': 0.6 }, g);
  [[22, 50, 0.085, -12], [50, 50, 0.08, 4], [78, 50.5, 0.082, 15]].forEach(([x, y, k, d], j) =>
    node('polygon', { points: tooth(poly, x, y, k, d), fill: j === 1 ? '#7a7a7a' : '#c4c4c4' }, g));
  node('rect', { x: 36, y: 35, width: 28, height: 30, fill: 'none', stroke: '#0072B2', 'stroke-width': 1, 'stroke-dasharray': '3 2' }, g);

  // 3. tilted tooth turned upright, with its long axis
  g = svgs[2];
  node('polygon', { points: tooth(poly, 29, 56, 0.12, 28), fill: '#d0d0d0' }, g);
  node('polygon', { points: tooth(poly, 71, 54, 0.12, 0), fill: '#7a7a7a' }, g);
  node('line', { x1: 71, x2: 71, y1: 28, y2: 80, stroke: '#0072B2', 'stroke-width': 0.8, 'stroke-dasharray': '2 2' }, g);
  node('path', { d: 'M36,30 Q50,18 60,30', fill: 'none', stroke: ink, 'stroke-width': 0.9 }, g);
  node('path', { d: 'M56.5,28 L60.5,30.5 L61,25.5', fill: 'none', stroke: ink, 'stroke-width': 0.9 }, g);

  // 4. the traced outline over a faint copy of the image
  g = svgs[3];
  node('polygon', { points: tooth(poly, 50, 50, 0.28), fill: '#efefef' }, g);
  node('polygon', { points: tooth(contour, 50, 50, 0.28), fill: 'none', stroke: '#777', 'stroke-width': 1.1 }, g);

  // 5. the Fourier reconstruction at 8 harmonics, over the outline
  g = svgs[4];
  const c0 = data.contour.reduce((a, q) => [a[0] + q[0], a[1] + q[1]], [0, 0]).map((v) => v / data.contour.length);
  const rec = rebuild(coef, 8, c0[0], c0[1], 200);
  node('polygon', { points: tooth(contour, 50, 50, 0.28), fill: 'none', stroke: '#c8c8c8', 'stroke-width': 1.1 }, g);
  node('polygon', { points: tooth(rec, 50, 50, 0.28), fill: 'none', stroke: '#0072B2', 'stroke-width': 1.1 }, g);

  // 6. a review card: thumbnail, a few fields, three buttons
  g = svgs[5];
  node('rect', { x: 10, y: 14, width: 80, height: 72, fill: '#fafafa', stroke: '#bbb', 'stroke-width': 0.6 }, g);
  node('polygon', { points: tooth(poly, 27, 38, 0.07), fill: '#8a8a8a' }, g);
  for (const y of [28, 34, 40, 46]) node('line', { x1: 44, x2: 82, y1: y, y2: y, stroke: soft, 'stroke-width': 1.6 }, g);
  [['#009E73', 16], ['#999', 41], ['#D55E00', 66]].forEach(([c, x]) =>
    node('rect', { x, y: 64, width: 19, height: 10, rx: 1.5, fill: c }, g));

  // 7. the start of a .nef file: header, then one row of coefficients per harmonic
  g = svgs[6];
  node('rect', { x: 14, y: 8, width: 72, height: 84, fill: '#fff', stroke: '#999' }, g);
  const mono = 'font-family:ui-monospace,Menlo,monospace;font-size:5.2px;fill:#555';
  const e1 = (v) => { const [m, x] = v.toExponential(3).split('e'); return (v < 0 ? '' : ' ') + m + 'e' + (x[0] === '-' ? '-' : '+') + x.replace(/^[+-]/, '').padStart(2, '0'); };
  const k = Math.hypot(coef[0][0], coef[0][2]);
  ['#CONST 0 0 0 0', '#HARMO 20', '1_1'].concat(coef.slice(0, 7).map((r) => e1(r[0] / k) + ' ' + e1(r[1] / k)))
    .forEach((t, j) => { const e = node('text', { x: 17, y: 17 + j * 7.3, style: mono }, g); e.textContent = t; });
}
