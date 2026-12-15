// Turns reminders off for one person. The link in the email carries the user id (u) and a signed token (t).
//   GET  with a valid token: shows a confirm page ("Stop court hearing reminders?"). It changes nothing, so mail
//        scanners that open links automatically cannot switch reminders off.
//   POST from that page's form (body u and t): turns reminders off and shows "You are unsubscribed."
//   POST from a mail app's one-click unsubscribe (body List-Unsubscribe=One-Click, u and t in the URL): turns
//        reminders off and returns JSON {ok:true}.
'use strict';

const lib = require('../lib/_lib.js');

const STYLE = 'font-family:system-ui,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1rem;line-height:1.6';
const HEAD = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>';
const page = function (title, inner) { return HEAD + title + '</title></head><body style="' + STYLE + '">' + inner + '</body></html>'; };
const esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

const DONE = page('Unsubscribed', '<h1>You are unsubscribed.</h1><p>You can turn reminders back on from your plan.</p>');

function confirmPage(u, t) {
  return page('Stop reminders?',
    '<h1>Stop court hearing reminders?</h1>' +
    '<p>You will stop getting these emails. You can turn reminders back on from your plan.</p>' +
    '<form method="post" action="/.netlify/functions/unsubscribe">' +
    '<input type="hidden" name="u" value="' + esc(u) + '"><input type="hidden" name="t" value="' + esc(t) + '">' +
    '<button type="submit" style="font:inherit;font-weight:700;min-height:48px;padding:.5rem 1.2rem;cursor:pointer">Stop reminders</button></form>');
}

function bodyText(event) {
  if (typeof event.body !== 'string') return '';
  return event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body;
}

exports.handler = async function (event) {
  const method = event.httpMethod;
  if (method !== 'GET' && method !== 'POST') return lib.respond(405, { error: 'method_not_allowed' }, { Allow: 'GET, POST' });

  const body = method === 'POST' ? bodyText(event) : '';
  const form = new URLSearchParams(body);
  const oneClick = form.get('List-Unsubscribe') === 'One-Click';
  const q = event.queryStringParameters || {};
  // the form sends u and t in the body; a mail app's one-click sends them in the URL
  const u = typeof form.get('u') === 'string' && form.get('u') ? form.get('u') : q.u;
  const t = typeof form.get('t') === 'string' && form.get('t') ? form.get('t') : q.t;
  if (typeof u !== 'string' || !lib.UUID.test(u) || !lib.verifyUnsub(u, t)) return lib.respond(400, { error: 'bad_request' });

  // A GET never changes anything. It only asks the person to confirm.
  if (method === 'GET') return lib.respond(200, confirmPage(u, t));

  try {
    const res = await lib.serviceFetch('/rest/v1/plans?user_id=eq.' + u, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ reminders_on: false })
    });
    if (!res.ok) {
      console.log(JSON.stringify({ fn: 'unsubscribe', status: res.status }));
      return lib.respond(500, { error: 'failed' });
    }
  } catch (e) {
    console.log(JSON.stringify({ fn: 'unsubscribe', status: 'error' }));
    return lib.respond(500, { error: 'failed' });
  }
  console.log(JSON.stringify({ fn: 'unsubscribe', status: 'ok' }));
  return oneClick ? lib.respond(200, { ok: true }) : lib.respond(200, DONE);
};
