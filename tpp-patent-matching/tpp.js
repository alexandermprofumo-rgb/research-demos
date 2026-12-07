// Ranks the 40 synthetic patents for each synthetic need, using the scores the
// pipeline's hybrid_search computed (retrieval.json), and draws the real run's counts.

const FUNNEL = [
  ['Lens.org patent database', 300e6, 'about 300 million',
   'Patents retrieved from Lens.org; scientific literature retrieved from OpenAlex and PubMed.'],
  ['Candidate pairs above retrieval threshold', 80665, null,
   'Each candidate may be evaluated against multiple product needs.'],
  ['Passed initial screening', 6811, null, 'A fast language model determines whether the candidate addresses the product need.'],
  ['Partial or strong requirement matches', 1469, null, 'A stronger model evaluates the patent claims against each requirement (1,141 partial matches, 328 strong matches).'],
  ['Passed constraint evaluation', 182, null, 'Evaluation of infrastructure, patent status and other disqualifying constraints. An additional 11 candidates were flagged.'],
  ['Partial or strong overall matches', 78, null, 'Overall feasibility assessment (35 strong matches, 43 partial matches).'],
  ['Completed modification analyses', 26, null, 'The strongest model proposes how each selected expired patent could be adapted to meet the product need.'],
];

const $ = (id) => document.getElementById(id);
let data;

function esc(s) { return s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]); }

function show(i) {
  const n = data.needs[i];
  document.querySelectorAll('#needs button').forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
  $('need').innerHTML = `<p><strong>${esc(n.title)}.</strong> ${esc(n.description)}</p>` +
    `<ul>${n.requirements.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>`;
  const rows = [...n.all_patents].sort((a, b) => b.combined - a.combined);
  const cut = data.cutoff, wf = data.w_faiss, wb = data.w_bm25;
  let html = '', cutDrawn = false;
  for (const p of rows) {
    if (!cutDrawn && p.combined < cut) {
      html += `<div class="cutrow">cutoff ${cut.toFixed(2)}: the ${rows.length - rows.filter((q) => q.combined < cut).length} patents above go on to the language models</div>`;
      cutDrawn = true;
    }
    const a = wf * p.faiss_norm * 100, b = wb * p.bm25_norm * 100;
    html += `<div class="row${p.combined < cut ? ' below' : ''}">` +
      `<span class="t" title="${esc(p.title)}">${esc(p.title)}</span>` +
      `<span class="track"><span class="seg" style="left:0;width:${a}%;background:#0072B2${p.combined < cut ? '80' : ''}"></span>` +
      `<span class="seg" style="left:${a}%;width:${b}%;background:#56B4E9${p.combined < cut ? '80' : ''}"></span>` +
      `<span class="cut" style="left:${cut * 100}%"></span></span>` +
      `<span class="num">${p.combined.toFixed(3)}</span></div>`;
  }
  $('bars').innerHTML = html;
}

function funnel() {
  const max = Math.log10(FUNNEL[0][1]);
  $('funnel').innerHTML = FUNNEL.map(([name, n, shown, what]) =>
    `<div class="frow"><span>${name}</span><span class="fbarwrap"><div class="fbar" style="width:${(Math.log10(n) / max) * 100}%"></div></span>` +
    `<span class="num">${shown || n.toLocaleString('en-US')}</span><span class="what">${what}</span></div>`).join('');
}

async function main() {
  data = await (await fetch('retrieval.json')).json();
  $('needs').innerHTML = data.needs.map((n, i) => `<button aria-pressed="false" data-i="${i}">${esc(n.title)}</button>`).join('');
  document.querySelectorAll('#needs button').forEach((b) => (b.onclick = () => show(+b.dataset.i)));
  show(0);
  funnel();
}
main();
