// The stages of the Innoget pipeline, in run order (run_challenge.STAGE_ORDER),
// with the system prompts each one sends (prompts.json, extracted from the code).

const STAGES = [
  { no: '1', name: 'Intake', who: 'Haiku', prompts: ['stage1_intake.FIT_SCREEN_SYSTEM'],
    text: 'Extracts the challenge\'s structured fields (title, company, deadline and requested solution) and uses a fast language model to determine whether a patent could plausibly address the problem. Requests for services, funding, distribution or personnel are excluded unless the model identifies a technical component that a patent could address.' },
  { no: '2', name: 'Requirements', who: 'Sonnet', prompts: ['stage2_structuring.SYSTEM'],
    text: 'Turns the challenge text into a list of requirements, constraints and exclusions, each marked as stated in the challenge or inferred from it. Operating ranges written in prose, such as a temperature window, become numbers with units, because later stages check candidates against them.' },
  { no: '2b', name: 'Requirement prioritization', who: 'Sonnet', prompts: ['stage2_structuring.ANNOTATE_SYSTEM'],
    text: 'Identifies the central technical requirement and separates technical requirements from submission deliverables, such as providing a virtual prototype. This prevents candidates from being ranked highly for satisfying numerous secondary requirements while failing to address the central problem.' },
  { no: '3', name: 'Search queries', who: 'Opus', prompts: ['stage3_query_generation.SYSTEM'],
    text: 'Restates the problem without industry-specific terminology, then generates two types of search queries: near-domain queries within the company\'s own field and far-domain queries targeting other industries that encounter the same physical problem.' },
  { no: '4', name: 'Retrieval', who: 'no model', prompts: [],
    text: 'Runs every query against the Lens.org patent database and a scholarly database, merges the results while keeping track of which query found what, and builds a fresh search index for this one challenge.' },
  { no: '5', name: 'Inspection', who: 'a person', prompts: [],
    text: 'Pauses the pipeline for human review of the search results, including candidate counts from far-domain queries and queries with low retrieval yields.' },
  { no: '6A', name: 'First screen', who: 'Haiku', prompts: ['stage6_selection.CRITERIA_SYSTEM', 'stage6_selection.TIER_A_SYSTEM'],
    text: 'Establishes challenge-specific evaluation criteria and screens each candidate against them. Candidates without a valid model response are retained to prevent potentially useful patents from being lost through parsing errors.' },
  { no: '5b', name: 'Disqualification gate', who: 'Haiku and Sonnet', prompts: ['stage5b_gate.MECHANISM_SYSTEM', 'stage5b_gate.COMMERCIALISED_SYSTEM'],
    text: 'Excludes patents already cited in the company\'s patent portfolio, patents without a transferable mechanical mechanism, and mechanisms already commercially available as identified products. Citation checks are performed programmatically; the other exclusions use language models.' },
  { no: '6B', name: 'Ranking', who: 'Sonnet', prompts: ['stage6_selection.TIER_B_SYSTEM'],
    text: 'Ranks candidates by their potential suitability for the challenge. Claims that a requirement is satisfied must be supported by a direct quotation from the patent; otherwise, the requirement is marked as unknown.' },
  { no: '6C', name: 'Deep evaluation', who: 'Opus', prompts: ['stage6_selection.TIER_C_SYSTEM'],
    text: 'Evaluates the highest-ranked candidates against each requirement, citing supporting patent text. If none satisfies the evaluation criteria, the next highest-ranked candidates are evaluated.' },
  { no: '7', name: 'Selection', who: 'no model', prompts: [],
    text: 'Selects the candidate using predefined decision rules and records the selection rationale. Also measures the distance between the patent\'s technical field and the company\'s field using cross-field citation frequencies.' },
  { no: '7b', name: 'Quantitative feasibility analysis', who: 'Opus, then the code is run', prompts: ['stage7b_analysis.ANALYSIS_SYSTEM', 'interpretation.SYSTEM', 'literature.SCREEN_SYSTEM'],
    text: 'Generates and executes a computational analysis script to estimate a relevant performance metric. Each input is identified as originating from the patent, published literature or an assumption. When patent claims permit multiple interpretations, the script evaluates each and reports the resulting range.' },
  { no: '–', name: 'Near-miss ledger', who: 'no model', prompts: [],
    text: 'Records each eliminated candidate, the stage and reason for its exclusion, and the conditions under which it could have been retained. If no candidate survives, this record constitutes the pipeline\'s output.' },
  { no: '8', name: 'Proposal', who: 'Opus', prompts: ['stage8_proposal.SYSTEM'],
    text: 'Drafts the proposal and programmatically checks its compliance with submission requirements.' },
  { no: '9', name: 'Review package', who: 'no model', prompts: [],
    text: 'Compiles the supporting patent excerpts, evaluation criteria, evidence gaps and selection rationale for independent human review. The pipeline does not submit proposals.' },
];

const LABELS = {
  'stage1_intake.FIT_SCREEN_SYSTEM': 'Fit screen',
  'stage2_structuring.SYSTEM': 'Requirement extraction',
  'stage2_structuring.ANNOTATE_SYSTEM': 'Requirement annotation',
  'stage3_query_generation.SYSTEM': 'Query generation',
  'stage6_selection.CRITERIA_SYSTEM': 'Evaluation criteria',
  'stage6_selection.TIER_A_SYSTEM': 'First screen',
  'stage5b_gate.MECHANISM_SYSTEM': 'Mechanism transferability',
  'stage5b_gate.COMMERCIALISED_SYSTEM': 'Is it already sold?',
  'stage6_selection.TIER_B_SYSTEM': 'Ranking',
  'stage6_selection.TIER_C_SYSTEM': 'Deep evaluation',
  'stage7b_analysis.ANALYSIS_SYSTEM': 'Analysis script generation',
  'interpretation.SYSTEM': 'Ambiguous claim interpretation',
  'literature.SCREEN_SYSTEM': 'Literature value verification',
  'stage8_proposal.SYSTEM': 'Proposal drafting',
};

let prompts = {};
const $ = (id) => document.getElementById(id);
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

function show(i) {
  const s = STAGES[i];
  document.querySelectorAll('#stages button').forEach((b, j) => b.setAttribute('aria-current', String(i === j)));
  const blocks = s.prompts.map((k, j) =>
    `<details class="prompt"${j === 0 ? ' open' : ''}><summary>Model prompt: ${LABELS[k]} ` +
    `<span style="color:#777">(${k.replace('.', ', ')})</span></summary><pre>${esc(prompts[k].trim())}</pre></details>`).join('');
  $('detail').innerHTML = `<h2>${s.no === '–' ? '' : s.no + '. '}${s.name}</h2><p class="who">${s.who}</p><p>${s.text}</p>` +
    (blocks || '<p style="color:#777">This stage runs without a language model.</p>');
  history.replaceState(null, '', '#' + encodeURIComponent(s.no === '–' ? 'ledger' : s.no));
}

async function main() {
  prompts = await (await fetch('prompts.json')).json();
  $('stages').innerHTML = STAGES.map((s, i) =>
    `<li><button data-i="${i}"><span class="no">${s.no}</span><span>${s.name}<span class="who">${s.who}</span></span></button></li>`).join('');
  document.querySelectorAll('#stages button').forEach((b) => (b.onclick = () => show(+b.dataset.i)));
  $('fixture').textContent = prompts._fixture.trim();
  const h = decodeURIComponent(location.hash.slice(1));
  const start = STAGES.findIndex((s) => s.no === h || (h === 'ledger' && s.no === '–'));
  show(start >= 0 ? start : 0);
}
main();
