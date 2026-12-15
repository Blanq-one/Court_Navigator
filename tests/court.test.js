// Run with: node --test
// The COURT block holds county details in one place. Things waiting on the court must stay off.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function courtBlock() {
  const m = html.match(/var COURT=(\{[\s\S]*?\n\});/);
  assert.ok(m, 'COURT block not found');
  return new Function('return ' + m[1])();
}

test('flags waiting on the court are off, and the hearing place is empty', function () {
  const c = courtBlock();
  assert.equal(c.showCoordinatorPhone, false);
  assert.equal(c.showRemoteLetter, false);
  assert.equal(c.hearingPlaceName, '');
  assert.equal(c.hearingAddress, '');
});

test('COURT holds the verified details', function () {
  const c = courtBlock();
  assert.equal(c.coordinatorPhone, '(260) 449-7662');
  assert.match(c.clerkForLetters, /715 S\. Calhoun St\., Room 201, Fort Wayne, IN 46802/);
  assert.match(c.legalLine, /Tuesdays 5 to 7 p\.m\., \(260\) 423-2358/);
  assert.match(c.transitPlannerUrl, /^https:\/\/fwcitilink\.com\/trip-planner\/$/);
});

test('only approved phone numbers appear in the page', function () {
  const found = (html.match(/\(\d{3}\) \d{3}-\d{4}/g) || []);
  const allowed = ['(260) 449-7662', '(260) 423-2358', '(260) 555-0123']; // coordinator (flagged off), legal line, demo tenant
  found.forEach(function (n) { assert.ok(allowed.indexOf(n) > -1, 'unapproved phone number ' + n); });
  // the coordinator number is only ever shown through the flag
  const uses = html.split('COURT.coordinatorPhone').length - 1;
  assert.equal(uses, 1);
  assert.ok(/COURT\.showCoordinatorPhone\?li\(/.test(html));
});

test('the interpreter and Zoom texts never state what is not confirmed', function () {
  assert.ok(!/eviction (?:cases|hearings) (?:are|is) covered/i.test(html));
  assert.ok(!/interpreters? (?:is|are) free/i.test(html));
  assert.ok(!/zoom\.us/i.test(html), 'never give out Zoom links');
});
