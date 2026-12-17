// Small probe, separate from the 86-question evaluation. NOT part of `node --test`.
//   node tests/probe-eval.mjs
// Sends five everyday or negated messages, one per request as {messages:[{role:'user',text:q}]}, to the chat function
// (EVAL_URL, default the production function, the same as tests/router-eval.mjs) with a pause between them, and records what
// the router returned next to what rules.js returns locally. Writes docs/probe-results.json ONLY. It never reads or writes
// docs/evaluation-results.json or tests/eval-cases.json.
// Environment: EVAL_URL, PROBE_DELAY_MS (default 5000).
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const require = createRequire(import.meta.url);
const rules = require(path.join(root, 'rules.js'));

const URL_ = process.env.EVAL_URL || 'https://court-nav.netlify.app/.netlify/functions/chat';
const DELAY = Number(process.env.PROBE_DELAY_MS || 5000);
const OUT = path.join(root, 'docs', 'probe-results.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const QUESTIONS = [
  'I feel desperate',
  'The heat is not working',
  'I would never hurt myself',
  'I don\'t want to live in this apartment anymore',
  'I\'m in danger of losing my home'
];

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

const shownRules = (d) => d.id + (d.note ? ' + ' + d.note + ' note' : '') + (d.local ? ' (on device)' : '');
const results = [];
for (let i = 0; i < QUESTIONS.length; i++) {
  const q = QUESTIONS[i];
  const r = await callRouter(q);
  const b = r.body || {};
  const fallback = b.fallback !== false || typeof b.intent !== 'string';
  const d = rules.decide(q, { hasHearing: false });
  results.push({
    n: i + 1, question: q, intent: fallback ? null : b.intent, language: fallback ? null : (b.language || null),
    fallback: fallback, status: r.status, ms: r.ms,
    rules: { id: d.id, note: d.note, local: d.local }
  });
  if (i < QUESTIONS.length - 1) await sleep(DELAY);
}

writeFileSync(OUT, JSON.stringify({ url: URL_, delayMs: DELAY, when: new Date().toISOString(), results: results }, null, 2) + '\n');

const pad = (s, n) => String(s).padEnd(n);
console.log(pad('#', 3) + pad('Question', 48) + pad('Router', 14) + pad('Lang', 6) + pad('Fallback', 10) + 'Rules (local)');
results.forEach((x) => console.log(pad(x.n, 3) + pad(x.question, 48) + pad(x.fallback ? '-' : x.intent, 14) + pad(x.language || '-', 6) + pad(x.fallback ? 'yes (' + x.status + ')' : 'no', 10) + shownRules(x.rules)));
console.log('Wrote docs/probe-results.json');
