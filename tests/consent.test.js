// Run with: node --test
// Sharing consent must match what court staff see (amendment E). These checks read index.html as text.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function shareFields() {
  const m = html.match(/var SHARE_FIELDS=(\[[\s\S]*?\n\]);/);
  assert.ok(m, 'SHARE_FIELDS not found in index.html');
  return new Function('return ' + m[1])();
}
function renderCourtSource() {
  const i = html.indexOf('function renderCourt()');
  const j = html.indexOf('/* ---------- read aloud');
  assert.ok(i > -1 && j > i, 'renderCourt not found');
  return html.slice(i, j);
}

test('every field the staff packet shows is named in the consent list', function () {
  const ids = shareFields().map(function (f) { return f.id; });
  const used = Array.from(renderCourtSource().matchAll(/\bsec\('(\w+)'/g)).map(function (m) { return m[1]; });
  assert.ok(used.length >= 4, 'found ' + used.length + ' packet fields');
  used.forEach(function (u) { assert.ok(ids.indexOf(u) > -1, 'packet shows "' + u + '", which the consent text does not list'); });
  // and the other way: the consent text does not promise a field the packet never shows
  ids.forEach(function (id) { assert.ok(used.indexOf(id) > -1, 'consent lists "' + id + '" but the packet never shows it'); });
});

test('packet content is only built through sec(), never as a loose paragraph in a data section', function () {
  const src = renderCourtSource();
  const packet = src.slice(src.indexOf("$('#packet').innerHTML='<h2>Packet:"));
  // every "<strong>Label:</strong>" line in the packet must sit inside a sec(...) call
  const labels = packet.match(/<strong>[^<]+:<\/strong>/g) || [];
  labels.forEach(function (l) {
    const at = packet.indexOf(l);
    const before = packet.slice(0, at);
    const open = before.lastIndexOf("sec('");
    const close = before.lastIndexOf("</p>')");
    assert.ok(open > -1 && open > close, l + ' is outside sec()');
  });
});

test('the consent list covers the four things staff may see', function () {
  const f = shareFields();
  const you = f.map(function (x) { return x.you; }).join(' | ');
  const staff = f.map(function (x) { return x.staff; }).join(' | ');
  [/hearing date/, /accommodation or interpreter need/, /Zoom or phone/, /other things that might get in/].forEach(function (re) {
    assert.match(you, re); assert.match(staff, re);
  });
});

test('no consent sentence is typed by hand: they are all built from SHARE_FIELDS', function () {
  const hits = Array.from(html.matchAll(/[Cc]ourt staff (?:can|would|may) see (?:only )?(.{0,14})/g));
  assert.ok(hits.length >= 4, 'found ' + hits.length);
  hits.forEach(function (m) {
    assert.ok(/^('\+shareList|<span id=")/.test(m[1]), 'hand-typed consent text: ' + m[0]);
  });
  assert.ok(/Let court staff see '\+shareList\('you'\)/.test(html), 'step 4 consent text');
  assert.ok(/Only if a tenant chooses to share: '\+shareList\('staff'\)/.test(html), 'tour text');
  assert.ok(/id="railShare"/.test(html) && /id="courtShare"/.test(html));
});

test('the README and the setup guide list the same fields staff may see', function () {
  const list = shareFields();
  const names = list.map(function (f) { return f.staff; });
  const joined = names.slice(0, -1).join(', ') + ', and ' + names[names.length - 1];
  ['README.md', path.join('docs', 'setup-accounts.md')].forEach(function (f) {
    const t = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    assert.ok(t.includes(joined), f + ' must contain: ' + joined);
    assert.match(t, /Something else/);
    assert.match(t, /other-language box/);
  });
});

test('free-text boxes are never part of the shared or saved data', function () {
  assert.ok(/var NEVER_SHARED=/.test(html));
  const plan = html.slice(html.indexOf('function planRow()'), html.indexOf('/* the demo buttons'));
  assert.ok(!/state\.other\b|state\.languageOther/.test(plan), 'planRow must not include free text');
  const q = html.slice(html.indexOf('function queueList()'), html.indexOf('function flags('));
  assert.ok(!/state\.other\b|state\.languageOther/.test(q), 'the staff queue must not include free text');
});
