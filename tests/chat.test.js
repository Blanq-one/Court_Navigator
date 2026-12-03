// Run with: node --test
// Uses a mocked fetch, so no real API key or network is needed.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { handler } = require('../netlify/functions/chat.js');
const INTENTS = require('../netlify/functions/intents.js');

let ipCount = 0;
function event(body, opts) {
  opts = opts || {};
  return {
    httpMethod: opts.method || 'POST',
    headers: { 'x-nf-client-connection-ip': opts.ip || '10.0.0.' + (++ipCount) },
    body: typeof body === 'string' ? body : JSON.stringify(body)
  };
}
const ask = function (text) { return { messages: [{ role: 'user', text: text }] }; };
const parse = function (res) { return JSON.parse(res.body); };

// Mock fetch that returns a model response with the given text, and records calls.
function mockModel(text, opts) {
  opts = opts || {};
  const calls = [];
  global.fetch = async function (url, init) {
    calls.push({ url: url, init: init });
    return {
      ok: opts.status ? opts.status < 300 : true,
      status: opts.status || 200,
      json: async function () { return { content: [{ type: 'text', text: text }] }; }
    };
  };
  return calls;
}

test.beforeEach(function (t) {
  process.env.ANTHROPIC_API_KEY = 'test-key-not-real';
  delete process.env.CHAT_MODEL;
  t.mock.method(console, 'log', function () {});
});

test('intents list has the expected ids and no answer text', function () {
  assert.deepEqual(INTENTS.map(function (i) { return i.id; }), ['crisis', 'urgent', 'danger', 'notice', 'papers', 'service', 'miss', 'diversion', 'hearing', 'hearing_date_missing', 'free_help', 'documents', 'next_steps', 'employer_note', 'ride', 'staff_help', 'advice', 'not_covered']);
  INTENTS.forEach(function (i) { assert.deepEqual(Object.keys(i), ['id', 'when']); });
});

test('only POST is allowed', async function () {
  const res = await handler(event(ask('hi'), { method: 'GET' }));
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers['Access-Control-Allow-Origin'], undefined);
});

test('bad input gets 400', async function () {
  mockModel('{}');
  for (const bad of ['not json', {}, { messages: [] }, { messages: 'hi' }, { messages: [{ role: 'user' }] },
    { messages: [{ role: 'system', text: 'x' }] }, { messages: [{ role: 'assistant', text: 'x' }] },
    { messages: [{ role: 'user', text: 'hi' }], extra: 1 }]) {
    const res = await handler(event(bad));
    assert.equal(res.statusCode, 400, JSON.stringify(bad));
  }
});

test('too many messages or text over 500 characters gets 400', async function () {
  mockModel('{}');
  const long = await handler(event(ask('a'.repeat(501))));
  assert.equal(long.statusCode, 400);
  const many = { messages: [] };
  for (let i = 0; i < 7; i++) many.messages.push({ role: i % 2 ? 'assistant' : 'user', text: 'x' });
  many.messages.push({ role: 'user', text: 'x' });
  assert.equal((await handler(event(many))).statusCode, 400);
});

test('rate limit returns 429 after 20 requests in the window', async function () {
  mockModel(JSON.stringify({ intent: 'hearing', language: 'en' }));
  const ip = '203.0.113.9';
  for (let i = 0; i < 20; i++) assert.equal((await handler(event(ask('hearing'), { ip: ip }))).statusCode, 200);
  assert.equal((await handler(event(ask('hearing'), { ip: ip }))).statusCode, 429);
});

test('unknown intent returns fallback', async function () {
  mockModel(JSON.stringify({ intent: 'tell_a_joke', language: 'en' }));
  assert.deepEqual(parse(await handler(event(ask('joke')))), { fallback: true });
});

test('a model reply of crisis, urgent or danger returns that id', async function () {
  const cases = [['crisis', 'es'], ['urgent', 'es'], ['danger', 'pt']];
  for (const c of cases) {
    mockModel(JSON.stringify({ intent: c[0], language: c[1] }));
    assert.deepEqual(parse(await handler(event(ask('mensaje corto')))), { intent: c[0], language: c[1], fallback: false });
  }
});

test('the system prompt lists the three safety ids and says to prefer them', async function () {
  const calls = mockModel(JSON.stringify({ intent: 'crisis', language: 'es' }));
  await handler(event(ask('ya no puedo mas')));
  const system = JSON.parse(calls[0].init.body).system;
  ['- crisis:', '- urgent:', '- danger:'].forEach(function (s) { assert.ok(system.includes(s), s); });
  assert.ok(system.includes('whenever they plausibly apply, even if the message is short or in another language'));
});

test('model reply that is not JSON returns fallback', async function () {
  mockModel('The hearing is the first court date.');
  assert.deepEqual(parse(await handler(event(ask('hearing')))), { fallback: true });
});

test('missing API key returns fallback and makes no call', async function () {
  delete process.env.ANTHROPIC_API_KEY;
  const calls = mockModel('{}');
  assert.deepEqual(parse(await handler(event(ask('hearing')))), { fallback: true });
  assert.equal(calls.length, 0);
});

test('a 400 from the API returns fallback and logs only the status code', async function () {
  const lines = [];
  console.log.mock.mockImplementation(function (s) { lines.push(String(s)); });
  global.fetch = async function () {
    return { ok: false, status: 400, json: async function () { return { error: { message: 'echoed: my secret question' } }; } };
  };
  assert.deepEqual(parse(await handler(event(ask('my secret question')))), { fallback: true });
  assert.equal(lines.length, 1);
  assert.equal(JSON.parse(lines[0]).status, 400);
  assert.ok(!/secret/.test(lines[0]));
});

test('API error or network failure returns fallback', async function () {
  mockModel('{}', { status: 404 });
  assert.deepEqual(parse(await handler(event(ask('hearing')))), { fallback: true });
  global.fetch = async function () { throw new Error('boom'); };
  assert.deepEqual(parse(await handler(event(ask('hearing')))), { fallback: true });
});

test('valid reply returns the intent and language', async function () {
  const calls = mockModel(JSON.stringify({ intent: 'miss', language: 'es' }));
  const res = await handler(event(ask('Dime que pasa si no voy a la corte')));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(parse(res), { intent: 'miss', language: 'es', fallback: false });
  assert.equal(res.headers['Access-Control-Allow-Origin'], undefined);
  const sent = JSON.parse(calls[0].init.body);
  assert.equal(calls[0].url, 'https://api.anthropic.com/v1/messages');
  assert.equal(sent.model, 'claude-haiku-5-5');
  assert.ok(!('temperature' in sent));
  assert.equal(sent.max_tokens, 60);
  assert.equal(calls[0].init.headers['x-api-key'], 'test-key-not-real');
});

test('CHAT_MODEL overrides the default model; JSON in a code fence still parses', async function () {
  process.env.CHAT_MODEL = 'some-other-model';
  const calls = mockModel('```json\n{"intent":"notice","language":"EN"}\n```');
  assert.deepEqual(parse(await handler(event(ask('notice')))), { intent: 'notice', language: 'en', fallback: false });
  assert.equal(JSON.parse(calls[0].init.body).model, 'some-other-model');
});

test('logs never contain message text', async function (t) {
  const lines = [];
  console.log.mock.mockImplementation(function (s) { lines.push(String(s)); });
  mockModel(JSON.stringify({ intent: 'hearing', language: 'en' }));
  await handler(event(ask('my secret question about Jordan')));
  assert.ok(lines.length > 0);
  lines.forEach(function (l) { assert.ok(!/secret|Jordan/.test(l)); });
});
