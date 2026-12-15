// Run with: node --test
// Colors for notices, tags, gold surfaces and focus outlines must stay at WCAG AA in light, dark and high contrast.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

test('notice, tag, gold and focus colors meet AA in all three themes', function () {
  const r = spawnSync(process.execPath, [path.join(__dirname, 'contrast-check.mjs')], { encoding: 'utf8' });
  assert.equal(r.status, 0, 'a contrast pair is below AA:\n' + r.stdout);
  assert.ok(!/\| FAIL \|/.test(r.stdout));
  assert.ok((r.stdout.match(/\| pass \|/g) || []).length >= 27);
});
