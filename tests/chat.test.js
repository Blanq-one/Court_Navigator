// Run with: node --test
// Uses a mocked fetch, so no real API key or network is needed.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { handler } = require('../netlify/functions/chat.js');

let ipCount = 0;
function event(body, opts) {
  opts = opts || {};
  return {
    httpMethod: opts.method || 'POST',
    headers: { 'x-nf-client-connection-ip': opts.ip || '10.0.0.' + (++ipCount) },
    body: typeof body === 'string' ? body : JSON.stringify(body)
  };
}
const ask = function (text, extra) { return Object.assign({ messages: [{ role: 'user', text: text }] }, extra || {}); };
const parse = function (res) { return JSON.parse(res.body); };

// Mock fetch that returns a model response with the given text, and counts calls.
function mockModel(text, opts) {
  opts = opts || {};
  const calls = [];
  global.fetch = async function (url, init) {
    calls.push({ url: url, init: init });
    return {
      ok: opts.status ? opts.status < 300 : true,
      status: opts.status || 200,
      json: async function () { return { stop_reason: 'end_turn', content: [{ type: 'text', text: text }] }; }
    };
  };
  return calls;
}
const good = JSON.stringify({ answer: 'Every eviction case gets an initial hearing, held in person.', sources: ['S1'], covered: true });

const logged = [];
test.beforeEach(function (t) {
  process.env.ANTHROPIC_API_KEY = 'test-key-not-real';
  delete process.env.CHAT_MODEL;
  t.mock.method(console, 'log', function () { logged.push(Array.prototype.join.call(arguments, ' ')); });
});

test('rejects bad input with 400', async function () {
  const calls = mockModel(good);
  const bad = [
    'not json',
    {},
    { messages: [] },
    { messages: 'hello' },
    { messages: Array.from({ length: 7 }, function () { return { role: 'user', text: 'hi' }; }) },
    { messages: [{ role: 'user', text: 'x'.repeat(501) }] },
    { messages: [{ role: 'user', text: '   ' }] },
    { messages: [{ role: 'system', text: 'hi' }] },
    { messages: [{ role: 'user', text: 'hi' }, { role: 'assistant', text: 'hello' }] },
    { messages: [{ role: 'user', text: 'hi', extra: 1 }] },
    ask('hi', { other: 1 }),
    ask('hi', { context: { name: 'Jordan' } }),
    ask('hi', { context: { situation: 'evicted' } }),
    ask('hi', { context: { daysUntilHearing: 'soon' } }),
    ask('hi', { context: { barriers: ['money'] } }),
    ask('hi', { context: { docsGathered: 99 } })
  ];
  for (const b of bad) {
    const res = await handler(event(b));
    assert.equal(res.statusCode, 400, 'expected 400 for ' + JSON.stringify(b));
  }
  assert.equal(calls.length, 0);
});

test('rejects non-POST with 405', async function () {
  const res = await handler(event(ask('hi'), { method: 'GET' }));
  assert.equal(res.statusCode, 405);
});

test('accepts valid context and sends it to the model', async function () {
  const calls = mockModel(good);
  const res = await handler(event(ask('What happens at my hearing?', {
    context: { situation: 'papers', daysUntilHearing: 6, barriers: ['work', 'ride'], docsGathered: 4 }
  })));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(parse(res), { answer: 'Every eviction case gets an initial hearing, held in person.', sources: ['S1'], fallback: false });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.anthropic.com/v1/messages');
  assert.equal(calls[0].init.headers['x-api-key'], 'test-key-not-real');
  const sent = JSON.parse(calls[0].init.body);
  assert.equal(sent.model, 'claude-haiku-5-5');
  assert.equal(sent.max_tokens, 400);
  assert.match(sent.system, /Hearing date: in 6 days/);
  assert.match(sent.system, /\[S5\][\s\S]*655/);
  assert.deepEqual(sent.messages, [{ role: 'user', content: 'What happens at my hearing?' }]);
});

test('CHAT_MODEL overrides the model', async function () {
  process.env.CHAT_MODEL = 'some-other-model';
  const calls = mockModel(good);
  await handler(event(ask('What is a summons?')));
  assert.equal(JSON.parse(calls[0].init.body).model, 'some-other-model');
});

test('distress, urgent and danger messages get fixed replies without calling fetch', async function () {
  const calls = mockModel(good);
  const cases = [
    ['I feel like giving up', /988/],
    ['I can’t go on', /988/],
    ['My landlord changed the locks', /This sounds urgent/],
    ['they locked me out last night', /This sounds urgent/],
    ['the water was shut off today', /This sounds urgent/],
    ['I am scared of my landlord, he threatened me', /call 911[\s\S]*1-800-799-7233/]
  ];
  for (const c of cases) {
    const body = parse(await handler(event(ask(c[0]))));
    assert.equal(body.fallback, false);
    assert.deepEqual(body.sources, []);
    assert.match(body.answer, c[1], c[0]);
  }
  assert.equal(calls.length, 0);
});

test('rate limit returns 429 after 20 requests in 10 minutes', async function () {
  const calls = mockModel(good);
  for (let i = 0; i < 20; i++) {
    const res = await handler(event(ask('What is a summons?'), { ip: '192.0.2.50' }));
    assert.equal(res.statusCode, 200, 'request ' + (i + 1));
  }
  const res = await handler(event(ask('What is a summons?'), { ip: '192.0.2.50' }));
  assert.equal(res.statusCode, 429);
  assert.equal(calls.length, 20);
  // Crisis messages still get their fixed reply, even when rate limited.
  const crisis = await handler(event(ask('I want to die'), { ip: '192.0.2.50' }));
  assert.equal(crisis.statusCode, 200);
  assert.match(parse(crisis).answer, /988/);
  // A different IP is not affected.
  assert.equal((await handler(event(ask('What is a summons?'), { ip: '192.0.2.51' }))).statusCode, 200);
});

test('invalid JSON from the model returns fallback', async function () {
  mockModel('Sure! Here is your answer: the hearing is in person.');
  assert.deepEqual(parse(await handler(event(ask('What happens at my hearing?')))), { fallback: true });
  mockModel(JSON.stringify({ sources: ['S1'], covered: true }));
  assert.deepEqual(parse(await handler(event(ask('What happens at my hearing?')))), { fallback: true });
});

test('unknown source ids are removed', async function () {
  mockModel(JSON.stringify({ answer: 'A summons is the court’s notice telling you to appear.', sources: ['S1', 'S9', 'wikipedia', 'S1', 'S2'], covered: true }));
  const body = parse(await handler(event(ask('What is a summons?'))));
  assert.deepEqual(body.sources, ['S1', 'S2']);
  assert.equal(body.fallback, false);
});

test('advice-style answers are replaced with the no-legal-advice reply', async function () {
  const advice = ['I recommend you move out before the hearing.', 'You will win this case.', 'You should pay the landlord now.', 'You must file an answer.', 'My advice is to contest it.'];
  for (const a of advice) {
    mockModel(JSON.stringify({ answer: a, sources: ['S3'], covered: true }));
    const body = parse(await handler(event(ask('Should I just ignore this?'))));
    assert.match(body.answer, /^I can’t tell you what to do in your case/, a);
    assert.deepEqual(body.sources, ['S4', 'S1']);
    assert.equal(body.fallback, false);
  }
});

test('missing API key returns fallback without calling fetch', async function () {
  delete process.env.ANTHROPIC_API_KEY;
  const calls = mockModel(good);
  const res = await handler(event(ask('What happens at my hearing?')));
  assert.deepEqual(parse(res), { fallback: true });
  assert.equal(calls.length, 0);
});

test('API errors, refusals and network failures return fallback', async function () {
  mockModel(good, { status: 404 });
  assert.deepEqual(parse(await handler(event(ask('What is a summons?')))), { fallback: true });
  mockModel(good, { status: 500 });
  assert.deepEqual(parse(await handler(event(ask('What is a summons?')))), { fallback: true });
  global.fetch = async function () { return { ok: true, status: 200, json: async function () { return { stop_reason: 'refusal', content: [] }; } }; };
  assert.deepEqual(parse(await handler(event(ask('What is a summons?')))), { fallback: true });
  global.fetch = async function () { const e = new Error('timed out'); e.name = 'TimeoutError'; throw e; };
  assert.deepEqual(parse(await handler(event(ask('What is a summons?')))), { fallback: true });
});

test('logs never contain message text', async function () {
  mockModel(good);
  await handler(event(ask('My secret question about Maple Street')));
  assert.ok(logged.length > 0);
  assert.ok(logged.every(function (l) { return l.indexOf('Maple') === -1 && l.indexOf('secret') === -1; }));
});
