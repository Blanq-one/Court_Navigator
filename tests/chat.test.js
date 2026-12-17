// Run with: node --test
// Uses a mocked fetch, so no real API key or network is needed.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { handler } = require('../netlify/functions/chat.js');
const INTENTS = require('../netlify/functions/intents.js');

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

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

// A Groq-shaped response.
function groqReply(content, status) {
  status = status || 200;
  return {
    ok: status < 300, status: status,
    json: async function () { return { choices: [{ message: { role: 'assistant', content: content } }] }; }
  };
}
function groqError(status, message) {
  return { ok: false, status: status, json: async function () { return { error: { message: message || 'error', type: 'invalid_request_error' } }; } };
}

// Mock fetch: each call gets the next response in the list (the last one repeats). Records calls.
function mockFetch(responses) {
  const calls = [];
  global.fetch = async function (url, init) {
    calls.push({ url: url, init: init, body: init && init.body ? JSON.parse(init.body) : null });
    const r = responses[Math.min(calls.length - 1, responses.length - 1)];
    if (r instanceof Error) throw r;
    return r;
  };
  return calls;
}
const route = function (intent, language) { return JSON.stringify({ intent: intent, language: language || 'en' }); };

// What the function wrote with console.error, as parsed objects. Reset before every test.
let errorLines = [];
const reasons = function () { return errorLines.map(function (l) { return JSON.parse(l).fallback_reason; }); };

test.beforeEach(function (t) {
  process.env.GROQ_API_KEY = 'test-key-not-real';
  delete process.env.GROQ_MODEL;
  errorLines = [];
  t.mock.method(console, 'log', function () {});
  t.mock.method(console, 'error', function (s) { errorLines.push(String(s)); });
});

test('intents list has the expected ids and no answer text', function () {
  assert.deepEqual(INTENTS.map(function (i) { return i.id; }), ['crisis', 'urgent', 'danger', 'notice', 'papers', 'service', 'miss', 'diversion', 'hearing', 'hearing_date_missing', 'free_help', 'documents', 'next_steps', 'employer_note', 'ride', 'remote', 'staff_help', 'laws', 'interpreter', 'advice', 'not_covered']);
  INTENTS.forEach(function (i) { assert.deepEqual(Object.keys(i), ['id', 'when']); });
});

test('only POST is allowed', async function () {
  const res = await handler(event(ask('hi'), { method: 'GET' }));
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers['Access-Control-Allow-Origin'], undefined);
});

test('bad input gets 400', async function () {
  mockFetch([groqReply('{}')]);
  for (const bad of ['not json', {}, { messages: [] }, { messages: 'hi' }, { messages: [{ role: 'user' }] },
    { messages: [{ role: 'system', text: 'x' }] }, { messages: [{ role: 'assistant', text: 'x' }] },
    { messages: [{ role: 'user', text: 'hi' }], extra: 1 }]) {
    const res = await handler(event(bad));
    assert.equal(res.statusCode, 400, JSON.stringify(bad));
  }
});

test('too many messages or text over 500 characters gets 400', async function () {
  mockFetch([groqReply('{}')]);
  const long = await handler(event(ask('a'.repeat(501))));
  assert.equal(long.statusCode, 400);
  const many = { messages: [] };
  for (let i = 0; i < 7; i++) many.messages.push({ role: i % 2 ? 'assistant' : 'user', text: 'x' });
  many.messages.push({ role: 'user', text: 'x' });
  assert.equal((await handler(event(many))).statusCode, 400);
});

test('rate limit returns 429 after 20 requests in the window', async function () {
  mockFetch([groqReply(route('hearing'))]);
  const ip = '203.0.113.9';
  for (let i = 0; i < 20; i++) assert.equal((await handler(event(ask('hearing'), { ip: ip }))).statusCode, 200);
  assert.equal((await handler(event(ask('hearing'), { ip: ip }))).statusCode, 429);
});

test('valid reply returns the intent and language', async function () {
  const calls = mockFetch([groqReply(route('miss', 'es'))]);
  const res = await handler(event(ask('Dime que pasa si no voy a la corte')));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(parse(res), { intent: 'miss', language: 'es', fallback: false });
  assert.equal(res.headers['Access-Control-Allow-Origin'], undefined);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, GROQ_URL);
  assert.equal(calls[0].init.method, 'POST');
});

test('request: Bearer key, default model, temperature 0, JSON mode, system prompt then the question', async function () {
  const calls = mockFetch([groqReply(route('hearing'))]);
  await handler(event({ messages: [{ role: 'user', text: 'first' }, { role: 'user', text: 'What happens at my hearing?' }] }));
  const c = calls[0];
  assert.equal(c.init.headers.Authorization, 'Bearer test-key-not-real');
  assert.equal(c.init.headers['Content-Type'], 'application/json');
  assert.equal(c.body.model, 'openai/gpt-oss-120b');
  assert.equal(c.body.temperature, 0);
  assert.deepEqual(c.body.response_format, { type: 'json_object' });
  assert.equal(c.body.messages[0].role, 'system');
  assert.ok(c.body.messages[0].content.includes('Reply with ONLY JSON'));
  ['- crisis:', '- urgent:', '- danger:', '- not_covered:'].forEach(function (s) { assert.ok(c.body.messages[0].content.includes(s), s); });
  assert.ok(c.body.messages[0].content.includes('whenever they plausibly apply, even if the message is short or in another language'));
  assert.ok(c.body.messages.slice(1).every(function (m) { return m.role === 'user'; }));
  assert.ok(c.body.messages.slice(1).map(function (m) { return m.content; }).join('\n').includes('What happens at my hearing?'));
  assert.ok(c.init.signal instanceof AbortSignal);
});

test('the request never contains a token-limit parameter', async function () {
  const calls = mockFetch([groqError(400, 'response_format is not supported'), groqReply(route('hearing'))]);
  await handler(event(ask('hearing')));
  assert.equal(calls.length, 2);
  calls.forEach(function (c) {
    Object.keys(c.body).forEach(function (k) { assert.ok(!/token/i.test(k), 'unexpected parameter ' + k); });
  });
});

test('GROQ_MODEL overrides the default model; an empty or whitespace-only one uses the default', async function () {
  process.env.GROQ_MODEL = 'some-other-model';
  let calls = mockFetch([groqReply(route('notice'))]);
  await handler(event(ask('notice')));
  assert.equal(calls[0].body.model, 'some-other-model');
  process.env.GROQ_MODEL = '  some-other-model \n';
  calls = mockFetch([groqReply(route('notice'))]);
  await handler(event(ask('notice')));
  assert.equal(calls[0].body.model, 'some-other-model');
  for (const blank of ['', '   ', '\t\n']) {
    process.env.GROQ_MODEL = blank;
    calls = mockFetch([groqReply(route('notice'))]);
    await handler(event(ask('notice')));
    assert.equal(calls[0].body.model, 'openai/gpt-oss-120b', JSON.stringify(blank));
  }
});

test('a model reply of crisis, urgent or danger returns that id', async function () {
  const cases = [['crisis', 'es'], ['urgent', 'es'], ['danger', 'pt']];
  for (const c of cases) {
    mockFetch([groqReply(route(c[0], c[1]))]);
    assert.deepEqual(parse(await handler(event(ask('mensaje corto')))), { intent: c[0], language: c[1], fallback: false });
  }
});

test('the router accepts laws and still rejects unknown ids', async function () {
  mockFetch([groqReply(route('laws'))]);
  assert.deepEqual(parse(await handler(event(ask('Which law says they can evict me?')))), { intent: 'laws', language: 'en', fallback: false });
  mockFetch([groqReply(route('laws_and_more'))]);
  assert.deepEqual(parse(await handler(event(ask('laws')))), { fallback: true });
});

test('the router accepts remote and still rejects unknown ids', async function () {
  mockFetch([groqReply(route('remote'))]);
  assert.deepEqual(parse(await handler(event(ask('Can I go to my hearing on Zoom?')))), { intent: 'remote', language: 'en', fallback: false });
  mockFetch([groqReply(route('remote_hearing'))]);
  assert.deepEqual(parse(await handler(event(ask('zoom')))), { fallback: true });
});

test('the router accepts interpreter and still rejects unknown ids', async function () {
  mockFetch([groqReply(route('interpreter', 'es'))]);
  assert.deepEqual(parse(await handler(event(ask('Necesito un int\u00e9rprete')))), { intent: 'interpreter', language: 'es', fallback: false });
  mockFetch([groqReply(route('interpreters'))]);
  assert.deepEqual(parse(await handler(event(ask('interpreter')))), { fallback: true });
});

test('the danger description says a threat to evict, sue or raise rent is not danger', function () {
  const d = INTENTS.filter(function (i) { return i.id === 'danger'; })[0];
  assert.ok(d.when.includes('A threat to evict, sue, or raise the rent is not danger.'));
});

test('unknown intent returns fallback', async function () {
  mockFetch([groqReply(route('tell_a_joke'))]);
  assert.deepEqual(parse(await handler(event(ask('joke')))), { fallback: true });
});

test('content that is not JSON returns fallback', async function () {
  mockFetch([groqReply('The hearing is the first court date.')]);
  assert.deepEqual(parse(await handler(event(ask('hearing')))), { fallback: true });
  mockFetch([{ ok: true, status: 200, json: async function () { return { choices: [] }; } }]);
  assert.deepEqual(parse(await handler(event(ask('hearing')))), { fallback: true });
});

test('a code-fenced JSON reply parses', async function () {
  mockFetch([groqReply('```json\n{"intent":"notice","language":"EN"}\n```')]);
  assert.deepEqual(parse(await handler(event(ask('notice')))), { intent: 'notice', language: 'en', fallback: false });
});

test('a 400 about response_format retries exactly once, without response_format', async function () {
  const calls = mockFetch([groqError(400, "'response_format' json_object is not supported with this model"), groqReply(route('free_help'))]);
  const res = await handler(event(ask('who can help')));
  assert.deepEqual(parse(res), { intent: 'free_help', language: 'en', fallback: false });
  assert.equal(calls.length, 2);
  assert.ok('response_format' in calls[0].body);
  assert.ok(!('response_format' in calls[1].body));
  assert.equal(calls[1].body.temperature, 0);
  assert.equal(calls[1].init.headers.Authorization, 'Bearer test-key-not-real');
});

test('the retry is validated the same way and is not repeated', async function () {
  let calls = mockFetch([groqError(400, 'bad response_format'), groqReply(route('tell_a_joke'))]);
  assert.deepEqual(parse(await handler(event(ask('x')))), { fallback: true });
  assert.equal(calls.length, 2);
  calls = mockFetch([groqError(400, 'bad response_format'), groqError(400, 'bad response_format')]);
  assert.deepEqual(parse(await handler(event(ask('x')))), { fallback: true });
  assert.equal(calls.length, 2);
});

test('a 400 that is not about response_format does not retry', async function () {
  const calls = mockFetch([groqError(400, 'messages must not be empty')]);
  assert.deepEqual(parse(await handler(event(ask('x')))), { fallback: true });
  assert.equal(calls.length, 1);
});

test('429, 401 and 500 return fallback without retrying', async function () {
  for (const status of [429, 401, 500]) {
    const calls = mockFetch([groqError(status, 'nope')]);
    assert.deepEqual(parse(await handler(event(ask('hearing')))), { fallback: true }, String(status));
    assert.equal(calls.length, 1);
  }
});

test('a timeout or network failure returns fallback', async function () {
  const timeout = new Error('The operation was aborted due to timeout'); timeout.name = 'TimeoutError';
  mockFetch([timeout]);
  assert.deepEqual(parse(await handler(event(ask('hearing')))), { fallback: true });
  mockFetch([new Error('boom')]);
  assert.deepEqual(parse(await handler(event(ask('hearing')))), { fallback: true });
});

test('missing API key returns fallback and never calls fetch', async function () {
  delete process.env.GROQ_API_KEY;
  const calls = mockFetch([groqReply('{}')]);
  assert.deepEqual(parse(await handler(event(ask('hearing')))), { fallback: true });
  assert.equal(calls.length, 0);
});

test('logs hold only a status and a duration, never message text', async function (t) {
  const lines = [];
  console.log.mock.mockImplementation(function (s) { lines.push(String(s)); });
  mockFetch([groqError(400, 'response_format echoed: my secret question about Jordan'), groqReply(route('hearing'))]);
  await handler(event(ask('my secret question about Jordan')));
  mockFetch([groqError(429, 'my secret question about Jordan')]);
  await handler(event(ask('my secret question about Jordan')));
  assert.equal(lines.length, 2);
  lines.forEach(function (l) {
    assert.ok(!/secret|Jordan|test-key/.test(l));
    assert.deepEqual(Object.keys(JSON.parse(l)).sort(), ['fn', 'ms', 'status']);
  });
  assert.equal(JSON.parse(lines[0]).status, 200);
  assert.equal(JSON.parse(lines[1]).status, 429);
});

// ---------- fallback reasons: named in the function log, never in the reply ----------

const FALLBACK = { fallback: true };
const logged = function () { return errorLines.map(function (l) { return JSON.parse(l); }); };
const groqErrorWith = function (status, error) { return { ok: false, status: status, json: async function () { return { error: error }; } }; };

test('no_key: logged, and the reply is exactly {"fallback":true}', async function () {
  delete process.env.GROQ_API_KEY;
  mockFetch([groqReply('{}')]);
  const res = await handler(event(ask('hearing')));
  assert.equal(res.statusCode, 200);
  assert.equal(res.body, '{"fallback":true}');
  assert.deepEqual(logged(), [{ fn: 'chat', fallback_reason: 'no_key' }]);
});

test('groq_http_<status>: the status, Groq\'s short error code and the model name are logged', async function () {
  const cases = [
    [401, { code: 'invalid_api_key', message: 'Invalid API Key', type: 'invalid_request_error' }, 'invalid_api_key'],
    [400, { code: 'model_decommissioned', message: 'The model has been decommissioned' }, 'model_decommissioned'],
    [404, { type: 'invalid_request_error', message: 'model not found' }, 'invalid_request_error'],
    [429, { code: 'rate_limit_exceeded', message: 'slow down' }, 'rate_limit_exceeded'],
    [500, { message: 'oops' }, null]
  ];
  for (const c of cases) {
    errorLines = [];
    mockFetch([groqErrorWith(c[0], c[1])]);
    const res = await handler(event(ask('hearing')));
    assert.equal(res.body, '{"fallback":true}');
    assert.deepEqual(logged(), [{ fn: 'chat', fallback_reason: 'groq_http_' + c[0], groq_code: c[2], model: 'openai/gpt-oss-120b' }], String(c[0]));
  }
});

test('groq_http_<status> names the model the function actually used', async function () {
  process.env.GROQ_MODEL = ' retired-model ';
  mockFetch([groqErrorWith(404, { code: 'model_not_found' })]);
  await handler(event(ask('hearing')));
  assert.equal(logged()[0].model, 'retired-model');
});

test('a Groq error code that is not a short identifier is not logged', async function () {
  mockFetch([groqErrorWith(400, { code: 'my secret question about Jordan', type: 'x'.repeat(200) })]);
  await handler(event(ask('hearing')));
  assert.equal(logged()[0].groq_code, null);
});

test('a 400 about response_format that fails again on the retry logs the retry\'s status', async function () {
  mockFetch([groqError(400, 'bad response_format'), groqErrorWith(404, { code: 'model_not_found' })]);
  const res = await handler(event(ask('hearing')));
  assert.equal(res.body, '{"fallback":true}');
  assert.deepEqual(reasons(), ['groq_http_404']);
});

test('groq_body_not_json: a 200 whose body cannot be parsed', async function () {
  mockFetch([{ ok: true, status: 200, json: async function () { throw new SyntaxError('Unexpected token <'); } }]);
  const res = await handler(event(ask('hearing')));
  assert.equal(res.body, '{"fallback":true}');
  assert.deepEqual(reasons(), ['groq_body_not_json']);
});

test('model_reply_not_json: text, an empty reply, and no choices', async function () {
  mockFetch([groqReply('The hearing is the first court date.')]);
  assert.deepEqual(parse(await handler(event(ask('hearing')))), FALLBACK);
  mockFetch([{ ok: true, status: 200, json: async function () { return { choices: [] }; } }]);
  assert.deepEqual(parse(await handler(event(ask('hearing')))), FALLBACK);
  assert.deepEqual(reasons(), ['model_reply_not_json', 'model_reply_not_json']);
});

test('model_reply_no_intent: JSON with no usable intent', async function () {
  for (const content of ['{"language":"en"}', '[1,2]', '{"intent":5}', 'null']) {
    mockFetch([groqReply(content)]);
    assert.deepEqual(parse(await handler(event(ask('hearing')))), FALLBACK, content);
  }
  assert.deepEqual(reasons(), ['model_reply_no_intent', 'model_reply_no_intent', 'model_reply_no_intent', 'model_reply_no_intent']);
});

test('intent_not_in_list: a well-formed reply naming an id that is not approved', async function () {
  mockFetch([groqReply(route('tell_a_joke'))]);
  const res = await handler(event(ask('joke')));
  assert.equal(res.body, '{"fallback":true}');
  assert.deepEqual(logged(), [{ fn: 'chat', fallback_reason: 'intent_not_in_list' }]);
});

test('timeout and fetch_error are told apart', async function () {
  const timeout = new Error('The operation was aborted due to timeout'); timeout.name = 'TimeoutError';
  mockFetch([timeout]);
  assert.equal((await handler(event(ask('hearing')))).body, '{"fallback":true}');
  mockFetch([new TypeError('fetch failed')]);
  assert.equal((await handler(event(ask('hearing')))).body, '{"fallback":true}');
  assert.deepEqual(logged(), [
    { fn: 'chat', fallback_reason: 'timeout' },
    { fn: 'chat', fallback_reason: 'fetch_error', err: 'TypeError' }
  ]);
});

test('rate_limited: logged, 429 with the same fallback body as before', async function () {
  mockFetch([groqReply(route('hearing'))]);
  const ip = '203.0.113.77';
  for (let i = 0; i < 20; i++) await handler(event(ask('hearing'), { ip: ip }));
  assert.deepEqual(errorLines, []);
  const res = await handler(event(ask('hearing'), { ip: ip }));
  assert.equal(res.statusCode, 429);
  assert.deepEqual(parse(res), { error: 'rate_limited', fallback: true });
  assert.deepEqual(logged(), [{ fn: 'chat', fallback_reason: 'rate_limited' }]);
});

test('a successful answer and a bad request write nothing to console.error', async function () {
  mockFetch([groqReply(route('miss'))]);
  await handler(event(ask('miss')));
  await handler(event('not json'));
  await handler(event(ask('hi'), { method: 'GET' }));
  assert.deepEqual(errorLines, []);
});

test('nothing logged contains the key, the question, or Groq\'s message text, on any fallback path', async function () {
  const QUESTION = 'my secret question about Jordan at 12 Elm Street';
  const GROQ_TEXT = 'Groq says: the request about Jordan was refused';
  const out = [];
  console.log.mock.mockImplementation(function (s) { out.push(String(s)); });
  console.error.mock.mockImplementation(function (s) { out.push(String(s)); });
  const timeout = new Error('timeout for ' + QUESTION); timeout.name = 'TimeoutError';
  const paths = [
    [groqErrorWith(401, { code: 'invalid_api_key', message: GROQ_TEXT })],
    [groqErrorWith(400, { message: GROQ_TEXT + ' response_format' }), groqErrorWith(404, { message: GROQ_TEXT })],
    [groqErrorWith(429, { code: GROQ_TEXT, message: GROQ_TEXT })],
    [{ ok: true, status: 200, json: async function () { throw new Error(GROQ_TEXT + QUESTION); } }],
    [groqReply(GROQ_TEXT + ' ' + QUESTION)],
    [groqReply('{"language":"en","note":"' + GROQ_TEXT + '"}')],
    [groqReply(JSON.stringify({ intent: GROQ_TEXT + QUESTION }))],
    [timeout],
    [new Error('boom ' + QUESTION + ' test-key-not-real')]
  ];
  for (const responses of paths) {
    mockFetch(responses);
    const res = await handler(event(ask(QUESTION)));
    assert.equal(res.body, '{"fallback":true}');
  }
  delete process.env.GROQ_API_KEY;
  assert.equal((await handler(event(ask(QUESTION)))).body, '{"fallback":true}');
  process.env.GROQ_API_KEY = 'test-key-not-real';

  assert.ok(out.length >= paths.length + 1);
  const joined = out.join('\n');
  ['test-key-not-real', 'secret', 'Jordan', 'Elm Street', 'Groq says', 'refused', 'Bearer'].forEach(function (needle) {
    assert.ok(!joined.includes(needle), 'log contains ' + needle);
  });
  // Every console.error line is one JSON object of short codes: nothing free-form.
  errorLines.forEach(function (l) {
    const o = JSON.parse(l);
    Object.keys(o).forEach(function (k) { assert.ok(['fn', 'fallback_reason', 'groq_code', 'model', 'err'].indexOf(k) > -1, k); });
    assert.ok(/^[a-z0-9_]+$/.test(o.fallback_reason));
  });
});
