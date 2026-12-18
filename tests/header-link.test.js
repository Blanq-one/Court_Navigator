// Run with: node --test
// The logo mark and the "Court Navigator" title in the header are one link to the Learn page.
// The markup and CSS are checked as text. The real route() function and the new click handler are cut out of
// index.html and run against a small stand-in page, so "from any view it lands on Learn and the plan is still
// there" is tested on the page's own code. No browser, no network.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').replace(/\r\n/g, '\n');

function between(start, end) {
  const a = html.indexOf(start);
  assert.ok(a > -1, 'missing: ' + start);
  const b = html.indexOf(end, a);
  assert.ok(b > a, 'missing: ' + end);
  return html.slice(a, b);
}

const HEADER = between('<header class="site">', '</header>');
const BRAND = between('<a class="brand"', '</a>') + '</a>';

test('the header brand is a real link to #learn wrapping the logo mark and the title', function () {
  assert.equal((HEADER.match(/<a /g) || []).length, 1, 'one link in the header');
  assert.ok(HEADER.includes('<a class="brand" href="#learn" aria-label="Court Navigator, go to the Learn page">'));
  assert.ok(BRAND.includes('<div class="mark" aria-hidden="true">CN</div>'));
  assert.ok(BRAND.includes('<b>Court Navigator</b>'));
  assert.ok(!/<div class="brand">/.test(html), 'the old non-link brand block is gone');
});

test('it uses the same hash target as the Learn nav item, and the same target as the breadcrumb Home link', function () {
  assert.ok(html.includes('<a href="#learn" data-nav="learn">Learn</a>'));
  assert.ok(html.includes('<a href="#learn">Home</a>'));
});

test('it is keyboard focusable: a plain link, no negative tabindex, after the skip link and before the search form', function () {
  assert.ok(!/tabindex/.test(BRAND));
  const body = html.slice(html.indexOf('<body>'));
  const firstFocusable = body.match(/<(a|button|input|select|textarea)\b[^>]*>/)[0];
  assert.ok(firstFocusable.includes('class="skip"') && firstFocusable.includes('href="#main"'), 'Skip to main content is still first: ' + firstFocusable);
  assert.ok(body.indexOf('<a class="skip"') < body.indexOf('<a class="brand"'));
  assert.ok(body.indexOf('<a class="brand"') < body.indexOf('id="siteSearch"'));
});

test('the look: no underline by default, hover underline like the nav links, 44px tap target, header focus ring kept', function () {
  const rules = html.slice(html.indexOf('.brand{display:flex'));
  assert.match(rules, /a\.brand\{color:inherit;text-decoration:none;min-height:44px\}/);
  assert.match(rules, /a\.brand:hover b\{text-decoration:underline;text-underline-offset:\.2em\}/);
  assert.ok(html.includes('nav.main a:hover{text-decoration:underline;'), 'the nav links use the same hover cue');
  // the existing focus rules already cover any focusable thing in the header, in every mode
  assert.ok(html.includes('header.site :focus-visible,nav.main :focus-visible'));
  assert.ok(html.includes('html[data-contrast="high"] :focus-visible{outline-color:var(--focus)}'));
  // the original brand rules are untouched
  assert.ok(html.includes('.brand{display:flex;align-items:center;gap:.8rem}'));
  assert.ok(html.includes('.brand b{font-family:var(--serif);font-size:1.5rem;line-height:1.1;display:block}'));
});

// ---------- the real route() and click handler, on a stand-in page ----------

const ROUTE = between('var VIEWS=', "$('#langHelpLearn')");
const HANDLER = between("$('a.brand').addEventListener", '\n\n/* ---------- routing on the hash');

function app(startHash) {
  const names = ['learn', 'my-case', 'ask', 'court'];
  const views = {};
  names.forEach(function (n) { views['#v-' + n] = { id: 'v-' + n, hidden: n !== 'learn' }; });
  const scrolls = [];
  const calls = [];
  let listener = null;
  const ctx = {
    location: { hash: startHash },
    document: { title: '', body: { attrs: {}, setAttribute: function (k, v) { this.attrs[k] = v; } }, getElementById: function () { return null; } },
    window: { scrollTo: function (x, y) { scrolls.push([x, y]); } },
    // the tenant's data: route() must leave all of it alone
    state: { name: 'Jordan', situation: 'papers', hearing: '2027-01-20', barriers: ['work', 'ride'], docs: { notice: true }, share: true, step: 5, signedIn: true },
    log: [{ role: 'me', text: 'What happens at my hearing?' }, { role: 'bot', text: 'answer' }],
    $: function (sel) {
      if (views[sel]) return views[sel];
      if (sel === '.view:not([hidden])') return names.map(function (n) { return views['#v-' + n]; }).filter(function (v) { return !v.hidden; })[0] || null;
      if (sel === '#q') return { value: '' };
      if (sel === '#crumbHere') return (ctx.crumb = ctx.crumb || { textContent: '' });
      if (sel === 'a.brand') return { addEventListener: function (type, fn) { assert.equal(type, 'click'); listener = fn; } };
      return null;
    },
    $$: function () { return []; },
    renderTopics: function () { calls.push('renderTopics'); },
    renderCase: function () { calls.push('renderCase'); },
    renderAsk: function () { calls.push('renderAsk'); },
    renderCourt: function () { calls.push('renderCourt'); },
    greet: function () { calls.push('greet'); }
  };
  const make = new Function('ctx', 'with (ctx) { ' + ROUTE + '\n' + HANDLER + '\n return route; }');
  const route = make(ctx);
  // what the browser does: a link to a different hash changes location.hash and fires hashchange; the same hash does nothing
  function click() {
    let prevented = false;
    listener({ preventDefault: function () { prevented = true; } });
    if (!prevented && ctx.location.hash !== '#learn') { ctx.location.hash = '#learn'; route(); }
    return prevented;
  }
  return { ctx: ctx, route: route, click: click, scrolls: scrolls, calls: calls, views: views };
}

const shownView = function (a) { return Object.keys(a.views).filter(function (k) { return !a.views[k].hidden; }).join(); };

test('clicking it from My plan, Ask and Court staff view lands on Learn at the top', function () {
  for (const from of ['#my-case', '#ask', '#court']) {
    const a = app(from);
    a.route(); // arrive on that view the way the page does
    assert.notEqual(shownView(a), '#v-learn', from);
    a.scrolls.length = 0;
    const prevented = a.click();
    assert.equal(prevented, false, 'the hash change does the navigation');
    assert.equal(a.ctx.location.hash, '#learn', from);
    assert.equal(shownView(a), '#v-learn', from);
    assert.equal(a.ctx.document.body.attrs['data-view'], 'learn');
    assert.equal(a.ctx.crumb.textContent, 'Learn');
    assert.deepEqual(a.scrolls[a.scrolls.length - 1], [0, 0], 'scrolled to the top: ' + from);
  }
});

test('the plan data and the chat are exactly as they were after going to Learn from any view', function () {
  for (const from of ['#my-case', '#ask', '#court']) {
    const a = app(from);
    a.route();
    const stateBefore = JSON.stringify(a.ctx.state);
    const logBefore = JSON.stringify(a.ctx.log);
    const logRef = a.ctx.log, stateRef = a.ctx.state;
    a.click();
    assert.equal(JSON.stringify(a.ctx.state), stateBefore, from);
    assert.equal(JSON.stringify(a.ctx.log), logBefore, from);
    assert.equal(a.ctx.state, stateRef, 'same object, not replaced');
    assert.equal(a.ctx.log, logRef, 'same array, not replaced');
    // going back to My plan renders from that same state
    a.ctx.location.hash = '#my-case'; a.route();
    assert.ok(a.calls.indexOf('renderCase') > -1);
    assert.equal(a.ctx.state.name, 'Jordan');
  }
});

test('already on Learn: the click only scrolls to the top and leaves everything alone', function () {
  const a = app('#learn');
  a.route();
  a.scrolls.length = 0; a.calls.length = 0;
  const prevented = a.click();
  assert.equal(prevented, true, 'no navigation is attempted');
  assert.deepEqual(a.scrolls, [[0, 0]]);
  assert.deepEqual(a.calls, [], 'nothing is re-rendered');
  assert.equal(shownView(a), '#v-learn');
});

test('neither the handler nor route() reloads the page or touches the tenant’s data', function () {
  const src = HANDLER + ROUTE;
  assert.ok(!/reload|location\.href|location\.assign|location\.replace|localStorage|sessionStorage|state\s*=[^=]|log\s*=[^=]/.test(src), 'no reload, no storage, no reset');
  assert.ok(HANDLER.includes("location.hash==='#learn'"));
});

test('the first-visit tour is untouched: it is still a modal dialog that traps focus, and nothing in it mentions the brand', function () {
  const tour = between('<dialog class="tour"', '</dialog>');
  assert.ok(!/brand/.test(tour));
  assert.ok(html.includes('tourEl.showModal()'));
  assert.ok(html.includes("var tourEl=$('#tour');"));
});
