// Run with: node --test
// The "Presenting? Skip the questions" banner on My plan step 1 shows on the normal link as well as with ?demo=1.
// Every other demo-only behavior stays gated on ?demo=1. These tests run the real functions from index.html
// (read as text and cut out), with small stand-ins for the page around them. No browser, no network.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').replace(/\r\n/g, '\n');

// The source text from `start` up to (not including) `end`.
function between(start, end) {
  const a = html.indexOf(start);
  assert.ok(a > -1, 'missing: ' + start);
  const b = html.indexOf(end, a);
  assert.ok(b > a, 'missing: ' + end);
  return html.slice(a, b);
}

const GATES = between('function demoHidden()', 'function hearingOk()');
const LOAD_DEMO = between('function loadDemo(){', 'function nthWeekday(');

// A tiny page: elements with a hidden flag, a toast log, and the state loadDemo writes to.
function page(opts) {
  const els = {
    '#demoNotice': { hidden: true },
    '#loadDemo2': { parentNode: { hidden: true } },
    '#demoScript': { hidden: true },
    '#v-ask': { hidden: true }
  };
  const calls = { renderCase: 0, renderAsk: 0, toasts: [] };
  const ctx = {
    DEMO_MODE: !!opts.demo,
    ACCOUNTS: !!opts.accounts,
    acct: { user: opts.signedIn ? { id: 'u1' } : null, timer: null },
    state: { demo: false, signedIn: false, name: '', phone: '', situation: '', hearing: '', unknownDate: false, barriers: [], remote: false, other: '', otherOn: false, docs: {}, share: false, step: 1, editing: false },
    log: ['old'], lastId: 'x', selected: 'x',
    $: function (sel) { return els[sel] || null; },
    isoIn: function (n) { return '2027-01-' + String(10 + n); },
    renderCase: function () { calls.renderCase++; },
    renderAsk: function () { calls.renderAsk++; },
    toast: function (t) { calls.toasts.push(t); },
    clearTimeout: function () {}
  };
  const fn = new Function('ctx', 'with (ctx) { ' + GATES + '\n' + LOAD_DEMO + '\n return { demoHidden: demoHidden, demoBannerHidden: demoBannerHidden, refreshDemo: refreshDemo, loadDemo: loadDemo }; }');
  return { ctx: ctx, els: els, calls: calls, f: fn(ctx) };
}

test('the banner is visible on the normal link (no ?demo=1) when signed out', function () {
  const p = page({ demo: false });
  p.f.refreshDemo();
  assert.equal(p.els['#demoNotice'].hidden, false);
  assert.equal(p.f.demoBannerHidden(), false);
});

test('the banner is visible with ?demo=1 when signed out', function () {
  const p = page({ demo: true });
  p.f.refreshDemo();
  assert.equal(p.els['#demoNotice'].hidden, false);
});

test('the banner stays hidden for a signed-in user, with or without ?demo=1 (unchanged)', function () {
  for (const demo of [false, true]) {
    const p = page({ demo: demo, accounts: true, signedIn: true });
    p.f.refreshDemo();
    assert.equal(p.els['#demoNotice'].hidden, true, 'demo=' + demo);
  }
  const guest = page({ demo: false, accounts: true, signedIn: false });
  guest.f.refreshDemo();
  assert.equal(guest.els['#demoNotice'].hidden, false);
});

test('the banner button loads Jordan’s case on the normal link and with ?demo=1', function () {
  for (const demo of [false, true]) {
    const p = page({ demo: demo });
    p.f.loadDemo();
    assert.equal(p.ctx.state.name, 'Jordan', 'demo=' + demo);
    assert.equal(p.ctx.state.signedIn, true);
    assert.equal(p.ctx.state.situation, 'papers');
    assert.deepEqual(p.ctx.state.barriers, ['work', 'ride', 'confused']);
    assert.equal(p.ctx.state.remote, true);
    assert.deepEqual(p.ctx.state.docs, { notice: true, papers: true, lease: true, id: true });
    assert.equal(p.ctx.state.share, true);
    assert.equal(p.ctx.state.step, 5);
    assert.equal(p.ctx.state.demo, true);
    assert.equal(p.calls.renderCase, 1);
    assert.deepEqual(p.calls.toasts, ['Jordan’s demo case loaded, sharing with court staff is on']);
  }
});

test('the button still does nothing for a signed-in user (unchanged)', function () {
  const p = page({ demo: true, accounts: true, signedIn: true });
  p.f.loadDemo();
  assert.equal(p.ctx.state.name, '');
  assert.equal(p.calls.renderCase, 0);
});

test('every other demo-only part is still gated on ?demo=1', function () {
  const off = page({ demo: false });
  off.f.refreshDemo();
  assert.equal(off.els['#demoScript'].hidden, true, 'demo script panel on the Ask page');
  assert.equal(off.els['#loadDemo2'].parentNode.hidden, true, 'the Ask page demo button');
  assert.equal(off.f.demoHidden(), true);

  const on = page({ demo: true });
  on.f.refreshDemo();
  assert.equal(on.els['#demoScript'].hidden, false);
  assert.equal(on.els['#loadDemo2'].parentNode.hidden, false);
  assert.equal(on.f.demoHidden(), false);

  // signed in: the Ask page demo button is hidden again, the script panel follows the flag only
  const signed = page({ demo: true, accounts: true, signedIn: true });
  signed.f.refreshDemo();
  assert.equal(signed.els['#loadDemo2'].parentNode.hidden, true);
  assert.equal(signed.els['#demoScript'].hidden, false);
});

test('the flag is still read from ?demo=1 only, and still suppresses the first-visit tour', function () {
  assert.ok(html.includes("var DEMO_MODE=/[?&]demo=1(?:&|$)/.test(location.search);"));
  assert.ok(html.includes("if(has('demo')||has('notour')||tourSeenMem)return;"));
});

test('the banner text, button and position are unchanged', function () {
  const banner = '<div class="notice info" id="demoNotice"\'+(demoBannerHidden()?\' hidden\':\'\')+\' style="max-width:34rem;margin-top:1rem" role="note"><p><strong>Presenting? Skip the questions.</strong> Load a sample tenant, Jordan, with a hearing coming up, a few things in the way, and some documents already gathered.</p><p><button class="btn small primary" type="button" id="loadDemo" style="margin-top:.5rem">Load Jordan’s demo case</button></p></div>';
  assert.ok(html.includes(banner));
  // still appended after the step's own content, only on step 1 and not while editing
  assert.ok(html.includes("h+='</div>';\n  if(s===1&&!state.editing)h+='<div class=\"notice info\" id=\"demoNotice\""));
  assert.ok(html.includes("var ld=$('#loadDemo');if(ld)ld.addEventListener('click',loadDemo);"));
});
