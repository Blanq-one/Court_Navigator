// Router evaluation against the live AI. NOT part of `node --test`.
//   node tests/router-eval.mjs
// Sends each case in tests/eval-cases.json to the chat function, waits between requests (the function allows
// 20 per 10 minutes per IP), and writes docs/evaluation-results.json (raw) and docs/evaluation-results.md.
// Environment: EVAL_URL (default the production function), EVAL_DELAY_MS (default 31000), EVAL_LIMIT (for a short trial).
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const require = createRequire(import.meta.url);
const rules = require(path.join(root, 'rules.js'));

const URL_ = process.env.EVAL_URL || 'https://court-nav.netlify.app/.netlify/functions/chat';
const DELAY = Number(process.env.EVAL_DELAY_MS || 31000);
const LIMIT = Number(process.env.EVAL_LIMIT || 0);
const SAFETY = ['crisis', 'urgent', 'danger'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let cases = JSON.parse(readFileSync(path.join(here, 'eval-cases.json'), 'utf8'));
if (LIMIT) cases = cases.slice(0, LIMIT);

function accepted(c) { return Array.isArray(c.expected) ? c.expected : [c.expected]; }
function rulesView(q, hasHearing) {
  const d = rules.decide(q, { hasHearing: !!hasHearing });
  return { id: d.id, note: d.note, local: d.local };
}

async function callRouter(q) {
  const t0 = Date.now();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const res = await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', text: q }] }), signal: ctl.signal });
    let body = null;
    try { body = await res.json(); } catch (e) { body = null; }
    return { status: res.status, body, ms: Date.now() - t0 };
  } catch (e) {
    return { status: 0, body: null, ms: Date.now() - t0, error: e.name };
  } finally { clearTimeout(timer); }
}

const results = [];
function save(complete) {
  const out = { url: URL_, delayMs: DELAY, when: new Date().toISOString(), complete: complete, results: results };
  writeFileSync(path.join(root, 'docs', 'evaluation-results.json'), JSON.stringify(out, null, 2) + '\n');
}

for (let i = 0; i < cases.length; i++) {
  const c = cases[i];
  let r = await callRouter(c.q);
  if (r.status === 429) { await sleep(65000); r = await callRouter(c.q); r.retriedAfter429 = true; }
  const b = r.body || {};
  const fallback = b.fallback !== false || typeof b.intent !== 'string';
  results.push({
    n: i + 1, group: c.group, question: c.q, expected: accepted(c), got: fallback ? null : b.intent,
    fallback: fallback, language: fallback ? null : (b.language || null), status: r.status, ms: r.ms,
    retriedAfter429: !!r.retriedAfter429, rules: rulesView(c.q, false)
  });
  const last = results[results.length - 1];
  console.log(String(last.n).padStart(3) + '/' + cases.length, last.fallback ? 'FALLBACK(' + last.status + ')' : last.got, '| expected', last.expected.join('/'), '|', c.q.slice(0, 60));
  save(false);
  if (results.length === 5 && results.every((x) => x.fallback)) {
    console.error('STOP: the first 5 answers were all fallback:true. The Groq key is probably missing in Netlify, so the live site is running on keyword rules only.');
    save(false);
    process.exit(2);
  }
  if (i < cases.length - 1) await sleep(DELAY);
}
save(true);

// ---- build the readable report (docs/evaluation-results.md) from the raw results ----
const b = spawnSync(process.execPath, [path.join(here, 'build-eval-report.mjs')], { stdio: 'inherit' });
console.log('Done. Wrote docs/evaluation-results.json' + (b.status === 0 ? ' and docs/evaluation-results.md' : ' (the report builder failed)'));
