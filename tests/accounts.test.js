// Run with: node --test
// Mocked fetch and fake keys only. No network and no real accounts.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const lib = require('../netlify/lib/_lib.js');
const deleteAccount = require('../netlify/functions/delete-account.js');
const unsubscribe = require('../netlify/functions/unsubscribe.js');
const reminders = require('../netlify/functions/send-reminders.js');

const UID = '11111111-2222-4333-8444-555555555555';
const OTHER = '99999999-2222-4333-8444-555555555555';

test.beforeEach(function (t) {
  process.env.SUPABASE_URL = 'https://example.supabase.test';
  process.env.SUPABASE_ANON_KEY = 'fake-anon';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake-service';
  process.env.RESEND_API_KEY = 'fake-resend';
  process.env.REMINDER_FROM = 'Court Navigator <reminders@example.test>';
  process.env.UNSUB_SECRET = 'fake-unsub-secret';
  process.env.SITE_URL = 'https://court-nav.example.test';
  t.mock.method(console, 'log', function () {});
});

const json = function (body, status) {
  return { ok: (status || 200) < 300, status: status || 200, headers: { get: function () { return ''; } }, json: async function () { return body; } };
};

// ---------- validatePlan ----------
const good = { situation: 'papers', hearing_date: '2026-07-01', barriers: ['work', 'ride'], docs: ['lease', 'id'], share: true, remote_request: true, language: 'es', reminders_on: false };

test('validatePlan accepts a good plan and an empty plan', function () {
  assert.equal(lib.validatePlan(good), true);
  assert.equal(lib.validatePlan({ situation: null, hearing_date: null, barriers: [], docs: [], share: false, reminders_on: false }), true);
  assert.equal(lib.validatePlan({}), true);
});

test('validatePlan accepts each saved language code and null', function () {
  ['es', 'my', 'other', null].forEach(function (l) { assert.equal(lib.validatePlan(Object.assign({}, good, { language: l })), true, String(l)); });
});

test('validatePlan rejects bad values', function () {
  const badFields = [
    { situation: 'evicted' },
    { barriers: ['work', 'flying'] },
    { docs: ['passport'] },
    { hearing_date: '2026-02-30' },
    { hearing_date: '07/01/2026' },
    { hearing_date: 20260701 },
    { barriers: ['work', 'ride', 'care', 'access', 'lang', 'phone', 'confused', 'work'] },
    { docs: ['lease', 'ledger', 'notice', 'papers', 'income', 'id', 'msgs', 'receipts', 'lease'] },
    { barriers: 'work' },
    { share: 'yes' },
    { language: 'Spanish' },
    { language: 'fr' },
    { language: 5 },
    { language: ['es'] },
    { remote_request: 'yes' },
    { remote_request: 1 },
    { remote_request: null },
    { reminders_on: 1 },
    { name: 'Jordan' }
  ];
  badFields.forEach(function (b) { assert.equal(lib.validatePlan(Object.assign({}, good, b)), false, JSON.stringify(b)); });
  [null, 'plan', 42, []].forEach(function (b) { assert.equal(lib.validatePlan(b), false, JSON.stringify(b)); });
});

// ---------- dates ----------
test('easternToday uses Eastern time, not UTC', function () {
  assert.equal(lib.easternToday(new Date('2026-06-10T03:30:00Z')), '2026-06-09'); // 11:30 pm the day before, EDT
  assert.equal(lib.easternToday(new Date('2026-06-10T14:00:00Z')), '2026-06-10');
  assert.equal(lib.easternToday(new Date('2026-01-15T04:59:00Z')), '2026-01-14'); // EST
});

test('dueKind for hearings 0, 1, 7, 2 and -1 days away', function () {
  assert.equal(lib.dueKind('2026-06-10', '2026-06-17'), 'week');
  assert.equal(lib.dueKind('2026-06-10', '2026-06-11'), 'day');
  assert.equal(lib.dueKind('2026-06-10', '2026-06-10'), 'today');
  assert.equal(lib.dueKind('2026-06-10', '2026-06-12'), null);
  assert.equal(lib.dueKind('2026-06-10', '2026-06-09'), null);
  assert.equal(lib.dueKind('2026-06-10', 'nonsense'), null);
});

test('dueKind is exact across daylight saving changes', function () {
  // Fall back: Sunday 2026-11-01 has 25 hours. Spring forward: Sunday 2026-03-08 has 23 hours.
  const dayBeforeFall = lib.easternToday(new Date('2026-10-31T16:00:00Z')); // 12:00 EDT Saturday
  assert.equal(dayBeforeFall, '2026-10-31');
  assert.equal(lib.dueKind(dayBeforeFall, '2026-11-01'), 'day');
  assert.equal(lib.dueKind(dayBeforeFall, '2026-11-07'), 'week');
  assert.equal(lib.dueKind('2026-11-01', '2026-11-01'), 'today');
  const dayBeforeSpring = lib.easternToday(new Date('2026-03-07T18:00:00Z')); // 1:00 pm EST Saturday
  assert.equal(dayBeforeSpring, '2026-03-07');
  assert.equal(lib.dueKind(dayBeforeSpring, '2026-03-08'), 'day');
  assert.equal(lib.dueKind(dayBeforeSpring, '2026-03-14'), 'week');
  assert.equal(lib.dueKind('2026-03-01', '2026-03-08'), 'week'); // the window spans the spring change
  assert.equal(lib.easternToday(new Date('2026-11-01T05:30:00Z')), '2026-11-01'); // 1:30 am EDT, first pass
  assert.equal(lib.easternToday(new Date('2026-11-01T06:30:00Z')), '2026-11-01'); // 1:30 am EST, second pass
});

// ---------- unsubscribe tokens ----------
test('verifyUnsub accepts a valid token and rejects wrong or missing ones', function () {
  const tok = lib.signUnsub(UID);
  assert.equal(typeof tok, 'string');
  assert.equal(lib.verifyUnsub(UID, tok), true);
  assert.equal(lib.verifyUnsub(OTHER, tok), false);
  assert.equal(lib.verifyUnsub(UID, tok.slice(0, -1) + (tok.slice(-1) === '0' ? '1' : '0')), false);
  assert.equal(lib.verifyUnsub(UID, 'short'), false);
  assert.equal(lib.verifyUnsub(UID, ''), false);
  assert.equal(lib.verifyUnsub(UID, undefined), false);
  assert.equal(lib.verifyUnsub('', tok), false);
  delete process.env.UNSUB_SECRET;
  assert.equal(lib.verifyUnsub(UID, tok), false);
  assert.equal(lib.signUnsub(UID), null);
});

// ---------- delete-account ----------
test('delete-account: no token or a bad token returns 401 and never calls the delete endpoint', async function () {
  const calls = [];
  global.fetch = async function (url, init) {
    calls.push({ url: String(url), method: (init && init.method) || 'GET' });
    return json({ message: 'invalid' }, 401);
  };
  const none = await deleteAccount.handler({ httpMethod: 'POST', headers: {} });
  assert.equal(none.statusCode, 401);
  assert.equal(calls.length, 0);
  const wrongScheme = await deleteAccount.handler({ httpMethod: 'POST', headers: { authorization: 'Basic abc' } });
  assert.equal(wrongScheme.statusCode, 401);
  const bad = await deleteAccount.handler({ httpMethod: 'POST', headers: { Authorization: 'Bearer not-a-real-token' } });
  assert.equal(bad.statusCode, 401);
  assert.ok(calls.every(function (c) { return c.method !== 'DELETE'; }));
  assert.equal(calls.filter(function (c) { return /admin\/users/.test(c.url); }).length, 0);
});

test('delete-account: only POST is allowed', async function () {
  global.fetch = async function () { throw new Error('should not be called'); };
  assert.equal((await deleteAccount.handler({ httpMethod: 'GET', headers: {} })).statusCode, 405);
});

test('delete-account: a valid token deletes that same user and nobody else', async function () {
  const calls = [];
  global.fetch = async function (url, init) {
    url = String(url); init = init || {};
    calls.push({ url: url, method: init.method || 'GET', headers: init.headers });
    if (url.endsWith('/auth/v1/user')) return json({ id: UID, email: 'person@example.test' });
    return json({});
  };
  const res = await deleteAccount.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer good-token' } });
  assert.equal(res.statusCode, 200);
  const verify = calls[0];
  assert.equal(verify.headers.apikey, 'fake-anon');
  assert.equal(verify.headers.Authorization, 'Bearer good-token');
  const dels = calls.filter(function (c) { return c.method === 'DELETE'; });
  assert.equal(dels.length, 1);
  assert.equal(dels[0].url, 'https://example.supabase.test/auth/v1/admin/users/' + UID);
  assert.equal(dels[0].headers.Authorization, 'Bearer fake-service');
});

// ---------- unsubscribe ----------
const unsubGet = function (u, t) { return { httpMethod: 'GET', queryStringParameters: { u: u, t: t } }; };
const unsubForm = function (u, t) { return { httpMethod: 'POST', queryStringParameters: {}, headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'u=' + encodeURIComponent(u) + '&t=' + encodeURIComponent(t) }; };

test('unsubscribe GET with a valid token only shows a confirm page and changes nothing', async function () {
  const calls = [];
  global.fetch = async function (url, init) { calls.push({ url: String(url), init: init }); return json({}, 204); };
  const res = await unsubscribe.handler(unsubGet(UID, lib.signUnsub(UID)));
  assert.equal(res.statusCode, 200);
  assert.match(res.body, /Stop court hearing reminders\?/);
  assert.match(res.body, /<form method="post"/);
  assert.match(res.body, /name="u" value="/);
  assert.match(res.body, /name="t" value="/);
  assert.ok(!/You are unsubscribed/.test(res.body));
  assert.equal(calls.length, 0, 'a GET must make no calls at all');
});

test('unsubscribe GET with a bad or missing token gets 400 and makes no calls', async function () {
  const calls = [];
  global.fetch = async function (url, init) { calls.push({ url: String(url), init: init }); return json({}, 204); };
  assert.equal((await unsubscribe.handler(unsubGet(UID, 'wrong'))).statusCode, 400);
  assert.equal((await unsubscribe.handler({ httpMethod: 'GET', queryStringParameters: { u: UID } })).statusCode, 400);
  assert.equal((await unsubscribe.handler({ httpMethod: 'GET', queryStringParameters: { t: lib.signUnsub(UID) } })).statusCode, 400);
  assert.equal((await unsubscribe.handler(unsubGet(OTHER, lib.signUnsub(UID)))).statusCode, 400);
  assert.equal(calls.length, 0);
});

test('unsubscribe form POST turns reminders off with one PATCH and shows the unsubscribed page', async function () {
  const calls = [];
  global.fetch = async function (url, init) { calls.push({ url: String(url), init: init }); return json({}, 204); };
  const res = await unsubscribe.handler(unsubForm(UID, lib.signUnsub(UID)));
  assert.equal(res.statusCode, 200);
  assert.match(res.headers['Content-Type'], /text\/html/);
  assert.match(res.body, /You are unsubscribed/);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.method, 'PATCH');
  assert.equal(calls[0].url, 'https://example.supabase.test/rest/v1/plans?user_id=eq.' + UID);
  assert.deepEqual(JSON.parse(calls[0].init.body), { reminders_on: false });
});

test('unsubscribe form POST with a bad token gets 400 and changes nothing', async function () {
  const calls = [];
  global.fetch = async function (url, init) { calls.push({ url: String(url), init: init }); return json({}, 204); };
  assert.equal((await unsubscribe.handler(unsubForm(UID, 'wrong'))).statusCode, 400);
  assert.equal((await unsubscribe.handler(unsubForm(OTHER, lib.signUnsub(UID)))).statusCode, 400);
  assert.equal((await unsubscribe.handler({ httpMethod: 'POST', queryStringParameters: {}, body: '' })).statusCode, 400);
  assert.equal(calls.length, 0);
});

test('unsubscribe accepts a mail app one-click POST and returns JSON', async function () {
  const calls = [];
  global.fetch = async function (url, init) { calls.push({ url: String(url), init: init }); return json({}, 204); };
  const res = await unsubscribe.handler({ httpMethod: 'POST', queryStringParameters: { u: UID, t: lib.signUnsub(UID) }, body: 'List-Unsubscribe=One-Click' });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(JSON.parse(res.body), { ok: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.method, 'PATCH');
  assert.equal((await unsubscribe.handler({ httpMethod: 'POST', queryStringParameters: { u: UID, t: 'x' }, body: 'List-Unsubscribe=One-Click' })).statusCode, 400);
  assert.equal((await unsubscribe.handler({ httpMethod: 'PUT', queryStringParameters: {} })).statusCode, 405);
});

test('unsubscribe reports a failed update as 500', async function () {
  global.fetch = async function () { return json({}, 500); };
  assert.equal((await unsubscribe.handler(unsubForm(UID, lib.signUnsub(UID)))).statusCode, 500);
});

// ---------- send-reminders ----------
// A fake Supabase + Resend. plans: [{user_id, hearing_date}], logged: ["uid|date|kind"]
function fakeWorld(plans, logged) {
  const w = { sent: [], logInserts: [], deleted: [], emailLookups: 0, plansQuery: '' };
  global.fetch = async function (url, init) {
    url = String(url); init = init || {};
    const method = init.method || 'GET';
    if (url.startsWith('https://api.resend.com/emails')) {
      w.sent.push({ payload: JSON.parse(init.body), headers: init.headers });
      return json({ id: 'x' });
    }
    if (url.includes('/rest/v1/plans') && method === 'GET') { w.plansQuery = url; return json(plans); }
    if (url.includes('/rest/v1/plans') && method === 'DELETE') { w.deleted.push(url); return json({}, 204); }
    if (url.includes('/rest/v1/reminder_log') && method === 'GET') {
      const m = /user_id=eq\.([^&]+)&hearing_date=eq\.([^&]+)&kind=eq\.(\w+)/.exec(url);
      return json(logged.indexOf(m[1] + '|' + m[2] + '|' + m[3]) > -1 ? [{ user_id: m[1] }] : []);
    }
    if (url.includes('/rest/v1/reminder_log') && method === 'POST') { w.logInserts.push(JSON.parse(init.body)); return json({}, 201); }
    const u = /\/auth\/v1\/admin\/users\/([^/?]+)/.exec(url);
    if (u) { w.emailLookups++; return json({ id: u[1], email: 'person-' + u[1].slice(0, 8) + '@example.test' }); }
    throw new Error('unexpected request ' + method + ' ' + url);
  };
  return w;
}
const uid = function (n) { return '00000000-0000-4000-8000-' + String(n).padStart(12, '0'); };
const NOW = new Date('2026-06-10T14:00:00Z'); // 10 June 2026, 10:00 in New York

test('send-reminders sends the right kind once, and skips a reminder already logged', async function (t) {
  const lines = [];
  console.log.mock.mockImplementation(function (s) { lines.push(String(s)); });
  const plans = [
    { user_id: uid(1), hearing_date: '2026-06-17' }, // week
    { user_id: uid(2), hearing_date: '2026-06-11' }, // day
    { user_id: uid(3), hearing_date: '2026-06-10' }, // today
    { user_id: uid(4), hearing_date: '2026-06-12' }, // 2 days: nothing due
    { user_id: uid(5), hearing_date: '2026-06-11' }  // day, but already sent
  ];
  const w = fakeWorld(plans, [uid(5) + '|2026-06-11|day']);
  const r = await reminders.run(NOW);
  assert.equal(r.sent, 3);
  assert.equal(w.sent.length, 3);
  assert.deepEqual(w.logInserts.map(function (x) { return x.kind; }), ['week', 'day', 'today']);
  assert.match(w.plansQuery, /reminders_on=eq\.true/);
  assert.match(w.plansQuery, /hearing_date=gte\.2026-06-10/);
  assert.match(w.plansQuery, /hearing_date=lte\.2026-06-17/);
  const bodies = w.sent.map(function (s) { return s.payload.text; });
  assert.match(bodies[0], /Your court hearing is in 7 days\./);
  assert.match(bodies[1], /Your court hearing is tomorrow\./);
  assert.match(bodies[2], /Your court hearing is today\./);
  w.sent.forEach(function (s) {
    assert.equal(s.payload.subject, 'Reminder: your court hearing');
    assert.match(s.payload.headers['List-Unsubscribe'], /^<https:\/\/court-nav\.example\.test\/\.netlify\/functions\/unsubscribe\?u=/);
    assert.equal(s.payload.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
    assert.equal(s.payload.from, 'Court Navigator <reminders@example.test>');
    assert.equal(s.headers.Authorization, 'Bearer fake-resend');
  });
  // running again with the log filled in sends nothing new
  const logged2 = w.logInserts.map(function (x) { return x.user_id + '|' + x.hearing_date + '|' + x.kind; }).concat([uid(5) + '|2026-06-11|day']);
  const w2 = fakeWorld(plans, logged2);
  assert.equal((await reminders.run(NOW)).sent, 0);
  assert.equal(w2.sent.length, 0);
});

test('send-reminders never puts a hearing date or an email address in the message or the logs', async function () {
  const lines = [];
  console.log.mock.mockImplementation(function (s) { lines.push(String(s)); });
  const w = fakeWorld([{ user_id: uid(1), hearing_date: '2026-06-17' }, { user_id: uid(2), hearing_date: '2026-06-11' }], []);
  await reminders.run(NOW);
  assert.equal(w.sent.length, 2);
  w.sent.forEach(function (s) {
    const to = s.payload.to[0];
    [s.payload.text, s.payload.html, s.payload.subject].forEach(function (part) {
      assert.ok(!part.includes(to), 'email address in message');
      assert.ok(!part.includes('@'), 'an @ in the message');
      assert.ok(!/2026|06-1|June|Jun /.test(part), 'a date in the message');
    });
  });
  assert.ok(lines.length > 0);
  lines.forEach(function (l) {
    assert.ok(!l.includes('@'), 'email in log');
    assert.ok(!/\d{4}-\d{2}-\d{2}/.test(l), 'date in log');
  });
  assert.ok(lines.some(function (l) { return JSON.parse(l).sent === 2; }));
});

test('send-reminders sends at most 90 emails in one run', async function () {
  const plans = [];
  for (let i = 1; i <= 120; i++) plans.push({ user_id: uid(i), hearing_date: '2026-06-17' });
  const w = fakeWorld(plans, []);
  const r = await reminders.run(NOW);
  assert.equal(r.sent, 90);
  assert.equal(w.sent.length, 90);
  assert.equal(w.logInserts.length, 90);
});

test('send-reminders deletes plans more than 30 days past, and does nothing without its settings', async function () {
  const w = fakeWorld([], []);
  await reminders.run(NOW);
  assert.equal(w.deleted.length, 1);
  assert.match(w.deleted[0], /hearing_date=lt\.2026-05-11$/);

  delete process.env.RESEND_API_KEY;
  const calls = [];
  global.fetch = async function (u) { calls.push(u); return json([]); };
  assert.equal((await reminders.run(NOW)).status, 'missing_env');
  assert.equal(calls.length, 0);
});
