// Turns reminders off for one person. GET from the link in the email, or POST for one-click
// unsubscribe from a mail app. The link carries the user id (u) and a signed token (t).
'use strict';

const lib = require('../lib/_lib.js');

const PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Unsubscribed</title></head>' +
  '<body style="font-family:system-ui,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1rem;line-height:1.6">' +
  '<h1>You are unsubscribed.</h1><p>You can turn reminders back on from your plan.</p></body></html>';

exports.handler = async function (event) {
  const method = event.httpMethod;
  if (method !== 'GET' && method !== 'POST') return lib.respond(405, { error: 'method_not_allowed' }, { Allow: 'GET, POST' });

  const q = event.queryStringParameters || {};
  const u = q.u, t = q.t;
  if (typeof u !== 'string' || !lib.UUID.test(u) || !lib.verifyUnsub(u, t)) return lib.respond(400, { error: 'bad_request' });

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
  return method === 'POST' ? lib.respond(200, { ok: true }) : lib.respond(200, PAGE);
};
