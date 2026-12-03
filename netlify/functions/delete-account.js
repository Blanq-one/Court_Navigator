// Deletes the signed-in person's own account. The person's access token is checked with Supabase first,
// and only that same user id is deleted. Plans and reminder_log rows go with it (on delete cascade).
'use strict';

const lib = require('../lib/_lib.js');

exports.handler = async function (event) {
  if (event.httpMethod !== 'POST') return lib.respond(405, { error: 'method_not_allowed' }, { Allow: 'POST' });

  const auth = lib.headerOf(event, 'authorization');
  const m = /^Bearer\s+(\S+)$/i.exec(auth || '');
  if (!m) return lib.respond(401, { error: 'unauthorized' });
  const token = m[1];

  const c = lib.supaConfig();
  if (!c.url || !c.service || !c.anon) {
    console.log(JSON.stringify({ fn: 'delete-account', status: 'missing_env' }));
    return lib.respond(500, { error: 'not_configured' });
  }

  try {
    // Who does this token belong to?
    const who = await fetch(c.url + '/auth/v1/user', { headers: { apikey: c.anon, Authorization: 'Bearer ' + token } });
    if (!who.ok) return lib.respond(401, { error: 'unauthorized' });
    const user = await who.json();
    if (!user || typeof user.id !== 'string' || !lib.UUID.test(user.id)) return lib.respond(401, { error: 'unauthorized' });

    // Delete that same user, and nobody else.
    const del = await lib.serviceFetch('/auth/v1/admin/users/' + user.id, { method: 'DELETE' });
    if (!del.ok) {
      console.log(JSON.stringify({ fn: 'delete-account', status: del.status }));
      return lib.respond(500, { error: 'delete_failed' });
    }
    console.log(JSON.stringify({ fn: 'delete-account', status: 'ok' }));
    return lib.respond(200, { ok: true });
  } catch (e) {
    console.log(JSON.stringify({ fn: 'delete-account', status: 'error' }));
    return lib.respond(500, { error: 'delete_failed' });
  }
};
