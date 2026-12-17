// Run with: node --test
// The "Why this, not ChatGPT?" info button and popup on the Learn page.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('the old ChatGPT box is gone and replaced by a real button with aria-haspopup', function () {
  assert.ok(!/How is this different from ChatGPT\?/.test(html));
  assert.ok(!/id="h-why"/.test(html));
  assert.match(html, /<button type="button" class="info-btn" id="whyBtn" aria-haspopup="dialog">/);
  assert.match(html, /Why this, not ChatGPT\?<\/button>/);
});

test('the popup is a modal dialog labelled by its title, with a close X and a Got it button', function () {
  assert.match(html, /<dialog class="infodlg" id="whyDlg" role="dialog" aria-modal="true" aria-labelledby="whyTitle">/);
  assert.match(html, /<h2 id="whyTitle" tabindex="-1">Why this and not ChatGPT\?<\/h2>/);
  assert.match(html, /id="whyX" aria-label="Close"/);
  assert.match(html, /id="whyOk">Got it<\/button>/);
  assert.match(html, /You can use a general chatbot too\. Here is what this adds:/);
});

test('the four bullets are the original words, and the consent bullet is still filled in', function () {
  ['Built only for Indiana eviction cases.', 'Answers show the court sources they come from.', 'It says when it does not know instead of guessing.'].forEach(function (b) {
    assert.ok(html.includes('<li>' + b + '</li>'), b);
  });
  assert.ok(/<li id="railShare"><\/li>/.test(html));
  assert.ok(/\$\('#railShare'\)\.textContent=/.test(html));
});

test('motion respects prefers-reduced-motion, and the handlers are attached once', function () {
  assert.match(html, /@media \(prefers-reduced-motion:no-preference\)\{dialog\.infodlg\[open\]/);
  assert.equal((html.match(/whyBtn\.onclick=/g) || []).length, 1);
  assert.equal((html.match(/whyDlg\.addEventListener\('close'/g) || []).length, 1);
  assert.ok(/html\.modal-open,html\.modal-open body\{overflow:hidden\}/.test(html));
});
