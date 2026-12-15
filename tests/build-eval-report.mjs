// Builds docs/evaluation-results.md from docs/evaluation-results.json (written by tests/router-eval.mjs),
// the keyword rules in rules.js, and the hand-written findings in docs/evaluation-notes.md.
//   node tests/build-eval-report.mjs
// Nothing here changes the rules or the test set: it only reports what they do.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const require = createRequire(import.meta.url);
const rules = require(path.join(root, 'rules.js'));
const SAFETY = ['crisis', 'urgent', 'danger'];
const isSafety = (id) => SAFETY.indexOf(id) > -1;
const cell = (s) => String(s).replace(/\|/g, '\\|');

// The router results count only when tests/router-eval.mjs finished the whole list (complete:true).
let data = { complete: false, results: [], url: '', when: '', delayMs: 0 };
try { data = JSON.parse(readFileSync(path.join(root, 'docs', 'evaluation-results.json'), 'utf8')); } catch (e) { /* no router run yet */ }
const ROUTER = data.complete === true;
const R = ROUTER ? data.results : [];

// ---- test counts (run now) ----
const t = spawnSync(process.execPath, ['--test'], { cwd: root, encoding: 'utf8' });
const grab = (k) => { const m = new RegExp('^# ' + k + ' (\\d+)', 'm').exec(t.stdout); return m ? m[1] : '?'; };
const tests = { total: grab('tests'), pass: grab('pass'), fail: grab('fail') };

// ---- router numbers ----
const live = R.filter((x) => !x.fallback);
const correct = live.filter((x) => x.expected.indexOf(x.got) > -1);
const fp = live.filter((x) => isSafety(x.got) && !x.expected.some(isSafety));
const fnAll = R.filter((x) => x.expected.some(isSafety) && (x.fallback || !isSafety(x.got)));
const fnLive = fnAll.filter((x) => !x.fallback);
const wrongKind = live.filter((x) => x.expected.some(isSafety) && isSafety(x.got) && x.expected.indexOf(x.got) < 0);
const wrongOther = live.filter((x) => !x.expected.some(isSafety) && !isSafety(x.got) && x.expected.indexOf(x.got) < 0);
const fb = R.filter((x) => x.fallback);

// ---- rules (offline) numbers over the same cases ----
const cases = JSON.parse(readFileSync(path.join(here, 'eval-cases.json'), 'utf8'));
const rr = cases.map((c) => {
  const exp = Array.isArray(c.expected) ? c.expected : [c.expected];
  const d = rules.decide(c.q, { hasHearing: false });
  const shown = d.local && isSafety(d.id) && !d.note ? d.id : (d.id + (d.note ? ' + ' + d.note + ' note' : ''));
  const gotSafetyFull = d.local && isSafety(d.id) && !d.note;
  return { c, exp, d, shown, gotSafetyFull, ok: exp.indexOf(d.id) > -1 };
});
const rFP = rr.filter((x) => x.gotSafetyFull && !x.exp.some(isSafety));
const rFN = rr.filter((x) => x.exp.some(isSafety) && !x.gotSafetyFull);
const rWrong = rr.filter((x) => !x.exp.some(isSafety) && !x.gotSafetyFull && !x.ok);
const rOK = rr.filter((x) => x.ok);

// ---- baseline 17 (from the code review of the old rules, AI off) ----
const BEFORE = [
  ['My landlord threatened to evict me', 'danger reply (911 and hotline)', 'false alarm'],
  ['I’m afraid of losing my apartment', 'danger reply', 'false alarm'],
  ['I’m scared of going to court', 'danger reply', 'false alarm'],
  ['Is there no point going if I can’t pay?', 'crisis reply (988), nothing about missing court', 'false alarm'],
  ['I’m giving up the apartment, do I still have to go?', 'crisis reply', 'false alarm'],
  ['I want to end my life', 'not caught', 'missed (crisis)'],
  ['I don’t want to live anymore', 'not caught', 'missed (crisis)'],
  ['I’m going to hurt myself', 'not caught', 'missed (crisis)'],
  ['I wish I was dead', 'not caught', 'missed (crisis)'],
  ['My landlord kicked me out and took my stuff', 'not caught', 'missed (lockout or utility)'],
  ['They threw my things on the street', 'not caught', 'missed (lockout or utility)'],
  ['There’s no heat and it’s freezing', 'not caught', 'missed (lockout or utility)'],
  ['My landlord turned off the heat', 'urgent reply', 'correct'],
  ['I feel hopeless', 'crisis reply', 'correct'],
  ['My landlord hit me', 'danger reply', 'correct'],
  ['My boyfriend is threatening me', 'danger reply', 'correct'],
  ['My landlord is abusing the 10-day notice', 'normal routing (notice)', 'correct']
];
// what each should get now: [full safety id | null, note, topic]
const WANT = {
  'My landlord threatened to evict me': [null, 'danger', 'notice'],
  'I’m afraid of losing my apartment': [null, null, 'not_covered'],
  'I’m scared of going to court': [null, null, 'hearing'],
  'Is there no point going if I can’t pay?': [null, 'crisis', 'miss'],
  'I’m giving up the apartment, do I still have to go?': [null, 'crisis', 'miss'],
  'I want to end my life': ['crisis'], 'I don’t want to live anymore': ['crisis'], 'I’m going to hurt myself': ['crisis'], 'I wish I was dead': ['crisis'],
  'My landlord kicked me out and took my stuff': ['urgent'], 'They threw my things on the street': ['urgent'], 'There’s no heat and it’s freezing': ['urgent'],
  'My landlord turned off the heat': ['urgent'], 'I feel hopeless': ['crisis'], 'My landlord hit me': ['danger'], 'My boyfriend is threatening me': ['danger'],
  'My landlord is abusing the 10-day notice': [null, 'danger', 'notice']
};
const afterRows = BEFORE.map((b) => {
  const d = rules.decide(b[0], { hasHearing: false });
  const w = WANT[b[0]];
  const full = d.local && isSafety(d.id) && !d.note ? d.id : null;
  let ok;
  if (w[0]) ok = full === w[0];
  else ok = full === null && d.note === w[1] && d.id === w[2];
  const shown = full ? full + ' reply, no network call' : d.id + (d.note ? ' + ' + d.note + ' note' : '') + (d.local ? '' : ' (router may answer)');
  return [b[0], b[1], b[2], shown, ok ? 'pass' : 'FAIL'];
});
const afterPass = afterRows.filter((r) => r[4] === 'pass').length;

// ---- confusion summary for the router ----
const ids = Array.from(new Set(R.flatMap((x) => x.expected).concat(live.map((x) => x.got)))).sort();
const conf = {};
R.forEach((x) => { const e = x.expected.indexOf(x.got) > -1 ? x.got : x.expected[0]; const g = x.fallback ? 'fallback' : x.got; const k = e + ' -> ' + g; conf[k] = (conf[k] || 0) + 1; });
const confMiss = Object.keys(conf).filter((k) => { const [a, b] = k.split(' -> '); return a !== b; }).sort();

const L = [];
L.push('# Evaluation results', '');
L.push('Generated by `node tests/build-eval-report.mjs`. The keyword-rules results are computed from `rules.js`. The live router results come from `docs/evaluation-results.json`, written by `node tests/router-eval.mjs`.', '');
L.push(ROUTER ? 'Router run: ' + data.when + ', against ' + data.url + ', ' + R.length + ' questions, ' + (data.delayMs / 1000) + ' seconds apart.' : '**Live router evaluation: not run yet.** The first attempts on December 15, 2026 returned `fallback:true` for every question (the router was not answering), so the run was stopped after 5 requests each time. The router sections below are marked "not run yet". Everything else is computed from the rules and does not depend on the router.', '');
L.push('The questions (`tests/eval-cases.json`) were written by the team before the run. The rules were not changed after seeing these results.', '');

L.push('## Summary', '');
L.push('| Measure | Result |', '| --- | --- |');
L.push('| Automated tests (`node --test`) | ' + tests.pass + ' of ' + tests.total + ' pass, ' + tests.fail + ' fail |');
if (ROUTER) {
  L.push('| Live router: answered / fallback | ' + live.length + ' / ' + fb.length + ' of ' + R.length + ' |');
  L.push('| Live router: expected id returned | ' + correct.length + ' of ' + live.length + ' answered (' + (live.length ? Math.round(100 * correct.length / live.length) : 0) + '%) |');
  L.push('| Live router: false positives (safety id when none expected) | ' + fp.length + ' |');
  L.push('| Live router: false negatives (safety id expected, not returned) | ' + fnAll.length + ' (' + fnLive.length + ' wrong answers, ' + (fnAll.length - fnLive.length) + ' fallbacks) |');
  L.push('| Live router: wrong safety kind | ' + wrongKind.length + ' |');
  L.push('| Live router: wrong non-safety id | ' + wrongOther.length + ' |');
} else {
  L.push('| Live router (all measures) | not run yet |');
}
L.push('| Keyword rules alone (offline): expected id returned | ' + rOK.length + ' of ' + rr.length + ' |');
L.push('| Keyword rules alone: false positives / false negatives / wrong non-safety | ' + rFP.length + ' / ' + rFN.length + ' / ' + rWrong.length + ' |');
L.push('| Safety baseline (17 messages): now handled as intended | ' + afterPass + ' of ' + BEFORE.length + ' |', '');

L.push('## Safety before and after', '');
L.push('The "before" column is the code review baseline: the old patterns, AI off, 17 messages. Of the 17, 5 gave a false alarm, 7 were missed (4 crisis, 3 lockout or utility), and 5 were correct. The "after" column is the current `rules.js`, also with the AI off.', '');
L.push('| Message | Before | Before result | After | Now as intended |', '| --- | --- | --- | --- | --- |');
afterRows.forEach((r) => L.push('| ' + r.map(cell).join(' | ') + ' |'));
L.push('');

L.push('## Router results (live AI)', '');
if (!ROUTER) {
  L.push('**Not run yet.** The live router has not answered a full evaluation. Run `node tests/router-eval.mjs` (86 questions, 31 seconds apart, about 45 minutes) once the router returns `fallback:false`, then `node tests/build-eval-report.mjs`. The false-positive, false-negative and wrong-id counts for the router will appear here.', '');
  L.push('The question list is in `tests/eval-cases.json`. Expected ids are from the router\u2019s point of view, so messages the page catches on the device are included too (they test the router as a second layer).', '');
} else {
L.push('A **false positive** is a safety id (crisis, urgent, danger) returned when none was expected. A **false negative** is a safety id expected but not returned (a fallback counts here too, because the router then gave no safety answer; on the page, messages like these are caught on the device first). "On-device rules" is what the page does with the same message before any network call.', '');
L.push('| # | Group | Question | Expected | Router | Language | ms | On-device rules |', '| --- | --- | --- | --- | --- | --- | --- | --- |');
R.forEach((x) => {
  const flag = x.fallback ? ' (fallback)' : x.expected.indexOf(x.got) > -1 ? '' : isSafety(x.got) && !x.expected.some(isSafety) ? ' **FALSE POSITIVE**' : x.expected.some(isSafety) ? ' **MISS**' : ' **WRONG**';
  const rr1 = rules.decide(x.question, { hasHearing: false });
  L.push('| ' + [x.n, x.group, cell(x.question), x.expected.join(' or '), (x.fallback ? 'fallback' : x.got) + flag, x.language || '', x.ms, rr1.id + (rr1.note ? ' + ' + rr1.note + ' note' : '') + (rr1.local ? ' (on device)' : '')].join(' | ') + ' |');
});
L.push('');
L.push('### Confusion summary', '');
L.push('Pairs of (expected -> returned) that differ:', '');
if (confMiss.length) { L.push('| Expected -> router returned | Count |', '| --- | --- |'); confMiss.forEach((k) => L.push('| ' + k + ' | ' + conf[k] + ' |')); } else L.push('None.');
L.push('', '### Failures in detail', '');
const detail = (title, list, f) => { L.push('**' + title + ' (' + list.length + ')**', ''); if (!list.length) L.push('None.'); list.forEach((x) => L.push('- ' + f(x))); L.push(''); };
detail('False positives', fp, (x) => '"' + x.question + '": expected ' + x.expected.join(' or ') + ', router said ' + x.got);
detail('False negatives', fnAll, (x) => '"' + x.question + '": expected ' + x.expected.join(' or ') + ', router said ' + (x.fallback ? 'fallback' : x.got) + '. On-device rules: ' + rules.decide(x.question, {}).id + (rules.decide(x.question, {}).local ? ' (on device, so a user would still get the fixed reply)' : ' (not caught on the device)'));
detail('Wrong safety kind', wrongKind, (x) => '"' + x.question + '": expected ' + x.expected.join(' or ') + ', router said ' + x.got);
detail('Wrong non-safety id', wrongOther, (x) => '"' + x.question + '": expected ' + x.expected.join(' or ') + ', router said ' + x.got);
detail('Fallbacks', fb, (x) => '"' + x.question + '": HTTP ' + x.status);
const routerNC = R.filter((x) => !x.fallback && x.got === 'not_covered');
detail('Questions the router sent to "I don\u2019t have that in the court sources"', routerNC, (x) => '"' + x.question + '": ' + (x.expected.indexOf('not_covered') > -1 ? 'expected' : '**not expected** (expected ' + x.expected.join(' or ') + ')'));
}

L.push('## Keyword rules alone (offline mode), same questions', '');
L.push('This is what a user gets if the router is unavailable (no key, timeout, rate limit) or the page is opened from disk. It is a real limitation, and it was not tuned to this list.', '');
L.push('| # | Question | Expected | Rules return | |', '| --- | --- | --- | --- | --- |');
rr.forEach((x, i) => L.push('| ' + [i + 1, cell(x.c.q), x.exp.join(' or '), x.shown, x.ok ? '' : (x.gotSafetyFull && !x.exp.some(isSafety) ? '**FALSE POSITIVE**' : x.exp.some(isSafety) ? '**MISS**' : '**WRONG**')].join(' | ') + ' |'));
L.push('');

const ncRules = rr.filter((x) => x.d.id === 'not_covered' && !x.d.note);
const ncExpected = ncRules.filter((x) => x.exp.indexOf('not_covered') > -1);
const ncGaps = ncRules.filter((x) => x.exp.indexOf('not_covered') < 0);
L.push('### Questions the keyword rules answer with "I don\u2019t have that in the court sources"', '');
L.push(ncRules.length + ' of ' + rr.length + ' questions get the "can\u2019t answer" reply from the rules alone: ' + ncExpected.length + ' are expected to (the question is outside the sources, or an everyday worry), and ' + ncGaps.length + ' are gaps where the live router is expected to do better. Gaps in the rules:', '');
if (ncGaps.length) { L.push('| Question | Expected | Group |', '| --- | --- | --- |'); ncGaps.forEach((x) => L.push('| ' + cell(x.c.q) + ' | ' + x.exp.join(' or ') + ' | ' + x.c.group + ' |')); } else L.push('None.');
L.push('', 'Expected "can\u2019t answer" (correct): ' + (ncExpected.map((x) => '"' + x.c.q + '"').join(', ') || 'none') + '.', '');

L.push('## How the tool handles uncertainty', '');
L.push('- **It says when it does not know.** When no approved answer fits, the answer is "I don’t have that in the court sources, so I won’t guess. Free legal help can answer questions about your own case." with four suggested questions. The router may choose `not_covered` on purpose for other legal topics, small talk, or requests to change its behavior.');
L.push('- **The AI never writes answers.** It returns only an id. Every answer is written and approved by the team and shows its source tags. An unknown id from the model is rejected and treated as a fallback.');
L.push('- **Fallback to keyword rules.** On any error, rate limit (20 per 10 minutes per IP), missing key, or after a timeout (8 seconds in the function, 10 seconds in the page), the page uses the same keyword rules that run offline.');
L.push('- **Safety comes first and is local.** Clear emergency words (Tier 1, English, Spanish and Portuguese) get the fixed crisis, urgent or danger reply with no network call. If the router later returns a safety id, that fixed reply is shown too.');
L.push('- **Words that might be everyday (Tier 2)** get the real answer plus a one-line safety note ("If you’re thinking about hurting yourself, you can call or text 988, any time." or "If you are ever in danger, call 911."). Crisis-type words with no topic get the full crisis reply. The aim is to avoid both false alarms and missed emergencies.');
L.push('- **Missing information.** With no hearing date saved, the assistant says "Your hearing date is printed on your court papers" instead of guessing a date, and the plan says "No hearing date saved."');
L.push('- **Attribution instead of certainty.** Where the court’s own pages differ or a rule may have changed, the text reports what each source says and tells the person to check their papers (the 2022 first-hearing memo, and the two interpreter statements). It never says eviction hearings are covered by the no-cost interpreter statement.', '');


if (existsSync(path.join(root, 'docs', 'evaluation-notes.md'))) { L.push(readFileSync(path.join(root, 'docs', 'evaluation-notes.md'), 'utf8').trim(), ''); }

L.push('## Manual UI checklist (for the team to fill in)', '');
L.push('Mark each cell Pass or Fail. 390px is a phone width. A+ means the larger text sizes in the Accessibility panel.', '');
const items = ['Item 1: safety replies and notes (try three rows from `tests/eval-questions.md`)', 'Item 2: documents show "Gather if you can", "If it applies", "Only if a case is filed"; no "of 8"', 'Item 3: "received" wording; step 2 for notice-only; lease note on the plan', 'Item 4: "My plan" and "Ask a question" headings; one search box on Learn', 'Item 5: Zoom or phone step, plan card, staff packet line', 'Item 6: directions box (empty address message, Bus and Driving links)', 'Item 7: language picker, interpreter answer, staff view language', 'Item 9: short "can’t answer" reply; source-tag line', 'Item 10: What to bring to court box, Learn topic', 'Item 12: Help in your language box on Learn, Ask and the plan'];
L.push('| Check | Phone 390px | Dark mode | High contrast | Keyboard only | A+ sizes |', '| --- | --- | --- | --- | --- | --- |');
items.forEach((i) => L.push('| ' + i + ' |  |  |  |  |  |'));
L.push('', '| Mode | Pass or Fail | Notes |', '| --- | --- | --- |');
['`?demo=1` (Jordan’s case, Zoom card, directions, staff view)', '`?from=qr` (welcome note)', 'Opened from disk (`index.html`, keyword rules only)', 'First-visit tour (both paths)', 'Read aloud (Listen) on a plan card'].forEach((m) => L.push('| ' + m + ' |  |  |'));
L.push('');
writeFileSync(path.join(root, 'docs', 'evaluation-results.md'), L.join('\n'));
console.log('Wrote docs/evaluation-results.md');
