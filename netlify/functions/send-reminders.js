// Scheduled daily (see netlify.toml). Emails people who turned reminders on, a week before, the day
// before, and the morning of their hearing. Emails never include the hearing date, a name, or any case
// detail. Logs hold counts and status codes only: never email addresses or message bodies.
'use strict';

const lib = require('../lib/_lib.js');

const MAX_PER_RUN = 90; // Resend's free plan allows 100 a day
const PHRASE = { week: 'in 7 days', day: 'tomorrow', today: 'today' };

function buildEmail(kind, siteUrl, unsubUrl) {
  const when = PHRASE[kind];
  const text = 'Your court hearing is ' + when + '. Check the time and place printed on your court papers. Plan to go in person unless the judge has said you can appear by Zoom or phone.\n\n' +
    'Free help: indianalegalhelp.org\nOpen Court Navigator: ' + siteUrl + '\n\nTo stop these emails: ' + unsubUrl + '\n';
  const html = '<p>Your court hearing is ' + when + '. Check the time and place printed on your court papers. Plan to go in person unless the judge has said you can appear by Zoom or phone.</p>' +
    '<p>Free help: indianalegalhelp.org<br>Open Court Navigator: <a href="' + siteUrl + '">' + siteUrl + '</a></p>' +
    '<p>To stop these emails: <a href="' + unsubUrl + '">unsubscribe</a></p>';
  return { subject: 'Reminder: your court hearing', text: text, html: html };
}

async function run(now) {
  const c = lib.supaConfig();
  const need = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'RESEND_API_KEY', 'REMINDER_FROM', 'UNSUB_SECRET', 'SITE_URL'];
  const missing = need.filter(function (k) { return !process.env[k]; });
  if (missing.length) {
    console.log(JSON.stringify({ fn: 'send-reminders', status: 'missing_env', count: missing.length }));
    return { sent: 0, status: 'missing_env' };
  }
  const siteUrl = process.env.SITE_URL.replace(/\/+$/, '');
  const today = lib.easternToday(now);
  const end = lib.addDaysStr(today, 7);
  const stats = { considered: 0, sent: 0, skipped: 0, failed: 0, cleaned: 0 };

  // a) people with reminders on and a hearing in the next 7 days
  const res = await lib.serviceFetch('/rest/v1/plans?select=user_id,hearing_date&reminders_on=eq.true&hearing_date=gte.' + today + '&hearing_date=lte.' + end);
  if (!res.ok) {
    console.log(JSON.stringify({ fn: 'send-reminders', status: 'query_failed', code: res.status }));
    return { sent: 0, status: 'query_failed' };
  }
  const rows = await res.json();

  for (const row of rows) {
    if (stats.sent >= MAX_PER_RUN) break;
    stats.considered++;
    const kind = lib.dueKind(today, row.hearing_date);
    if (!kind || !lib.UUID.test(row.user_id)) { stats.skipped++; continue; }
    try {
      // b) skip if this reminder was already sent
      const q = '/rest/v1/reminder_log?select=user_id&user_id=eq.' + row.user_id + '&hearing_date=eq.' + row.hearing_date + '&kind=eq.' + kind;
      const logRes = await lib.serviceFetch(q);
      if (logRes.ok && (await logRes.json()).length) { stats.skipped++; continue; }
      if (!logRes.ok) { stats.failed++; continue; }

      const userRes = await lib.serviceFetch('/auth/v1/admin/users/' + row.user_id);
      if (!userRes.ok) { stats.failed++; continue; }
      const email = (await userRes.json()).email;
      if (!email) { stats.skipped++; continue; }

      const unsubUrl = siteUrl + '/.netlify/functions/unsubscribe?u=' + row.user_id + '&t=' + lib.signUnsub(row.user_id);
      const msg = buildEmail(kind, siteUrl, unsubUrl);
      const send = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: process.env.REMINDER_FROM, to: [email], subject: msg.subject, text: msg.text, html: msg.html,
          headers: { 'List-Unsubscribe': '<' + unsubUrl + '>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' }
        })
      });
      if (!send.ok) { stats.failed++; console.log(JSON.stringify({ fn: 'send-reminders', status: 'resend_error', code: send.status })); continue; }
      stats.sent++;
      await lib.serviceFetch('/rest/v1/reminder_log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal,resolution=ignore-duplicates' },
        body: JSON.stringify({ user_id: row.user_id, hearing_date: row.hearing_date, kind: kind })
      });
    } catch (e) {
      stats.failed++;
    }
  }

  // e) privacy clean-up: delete plans whose hearing was more than 30 days ago
  try {
    const del = await lib.serviceFetch('/rest/v1/plans?hearing_date=lt.' + lib.addDaysStr(today, -30), { method: 'DELETE', headers: { Prefer: 'return=minimal,count=exact' } });
    const range = del.headers && del.headers.get ? del.headers.get('content-range') : '';
    const m = /\/(\d+)$/.exec(range || '');
    stats.cleaned = m ? Number(m[1]) : 0;
    if (!del.ok) console.log(JSON.stringify({ fn: 'send-reminders', status: 'cleanup_failed', code: del.status }));
  } catch (e) { /* counts only */ }

  console.log(JSON.stringify({ fn: 'send-reminders', status: 'done', considered: stats.considered, sent: stats.sent, skipped: stats.skipped, failed: stats.failed, cleaned: stats.cleaned }));
  return { sent: stats.sent, status: 'done' };
}

exports.run = run;
exports.buildEmail = buildEmail;
exports.handler = async function () {
  const r = await run(new Date());
  return { statusCode: 200, body: JSON.stringify({ status: r.status, sent: r.sent }) };
};
