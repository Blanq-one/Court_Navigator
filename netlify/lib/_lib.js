// Shared helpers for the account functions. Lives outside netlify/functions so it is not deployed as an endpoint. No dependencies: Node's built-in fetch and crypto only.
// Secrets come from environment variables and never reach the browser.
'use strict';

const crypto = require('node:crypto');

const SITUATIONS = ['notice', 'papers', 'judgment', 'unsure'];
const BARRIERS = ['work', 'ride', 'care', 'access', 'lang', 'phone', 'confused'];
const DOCS = ['lease', 'ledger', 'notice', 'papers', 'income', 'id', 'msgs', 'receipts'];
const LANGUAGES = ['es', 'my', 'other'];
const PLAN_KEYS = ['user_id', 'situation', 'hearing_date', 'barriers', 'docs', 'share', 'remote_request', 'language', 'reminders_on', 'updated_at'];

// ---------- plan validation (same allowed lists as supabase/schema.sql) ----------
function validDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const p = s.split('-').map(Number);
  const d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  return d.getUTCFullYear() === p[0] && d.getUTCMonth() === p[1] - 1 && d.getUTCDate() === p[2];
}

function listOk(v, allowed) {
  return Array.isArray(v) && v.length <= allowed.length &&
    v.every(function (x, i) { return typeof x === 'string' && allowed.indexOf(x) > -1 && v.indexOf(x) === i; });
}

function validatePlan(p) {
  if (p === null || typeof p !== 'object' || Array.isArray(p)) return false;
  if (!Object.keys(p).every(function (k) { return PLAN_KEYS.indexOf(k) > -1; })) return false;
  if (p.situation !== undefined && p.situation !== null && SITUATIONS.indexOf(p.situation) < 0) return false;
  if (p.hearing_date !== undefined && p.hearing_date !== null && !validDate(p.hearing_date)) return false;
  if (p.barriers !== undefined && !listOk(p.barriers, BARRIERS)) return false;
  if (p.docs !== undefined && !listOk(p.docs, DOCS)) return false;
  if (p.share !== undefined && typeof p.share !== 'boolean') return false;
  if (p.language !== undefined && p.language !== null && LANGUAGES.indexOf(p.language) < 0) return false;
  if (p.remote_request !== undefined && typeof p.remote_request !== 'boolean') return false;
  if (p.reminders_on !== undefined && typeof p.reminders_on !== 'boolean') return false;
  return true;
}

// ---------- dates ----------
// Today's date in Eastern time as YYYY-MM-DD.
function easternToday(now) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(now || new Date());
  const get = function (t) { return parts.filter(function (x) { return x.type === t; })[0].value; };
  return get('year') + '-' + get('month') + '-' + get('day');
}

function dayNumber(s) {
  const p = s.split('-').map(Number);
  return Date.UTC(p[0], p[1] - 1, p[2]) / 86400000; // whole calendar days, so daylight saving never matters
}

function addDaysStr(s, n) {
  const d = new Date((dayNumber(s) + n) * 86400000);
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
}

// Which reminder is due: "week" (7 days before), "day" (1 day before), "today", or null.
function dueKind(todayStr, hearingStr) {
  if (!validDate(todayStr) || !validDate(hearingStr)) return null;
  const n = dayNumber(hearingStr) - dayNumber(todayStr);
  return n === 7 ? 'week' : n === 1 ? 'day' : n === 0 ? 'today' : null;
}

// ---------- unsubscribe tokens ----------
function hmac(userId) {
  return crypto.createHmac('sha256', process.env.UNSUB_SECRET).update('unsub:' + userId).digest('hex');
}
function signUnsub(userId) {
  if (!process.env.UNSUB_SECRET || typeof userId !== 'string' || !userId) return null;
  return hmac(userId);
}
function verifyUnsub(userId, token) {
  if (!process.env.UNSUB_SECRET || typeof userId !== 'string' || !userId || typeof token !== 'string' || !token) return false;
  const a = Buffer.from(hmac(userId), 'utf8');
  const b = Buffer.from(token, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---------- Supabase over HTTP, with the service key (server only) ----------
function supaConfig() {
  const url = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const anon = process.env.SUPABASE_ANON_KEY || '';
  return { url: url, service: service, anon: anon };
}

function serviceFetch(path, init) {
  const c = supaConfig();
  init = init || {};
  init.headers = Object.assign({ apikey: c.service, Authorization: 'Bearer ' + c.service }, init.headers || {});
  return fetch(c.url + path, init);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function respond(statusCode, body, headers) {
  const isStr = typeof body === 'string';
  return {
    statusCode: statusCode,
    headers: Object.assign({ 'Content-Type': isStr ? 'text/html; charset=utf-8' : 'application/json', 'Cache-Control': 'no-store' }, headers || {}),
    body: isStr ? body : JSON.stringify(body)
  };
}

function headerOf(event, name) {
  const h = event.headers || {};
  const k = Object.keys(h).filter(function (x) { return x.toLowerCase() === name; })[0];
  return k ? h[k] : '';
}

module.exports = {
  SITUATIONS, BARRIERS, DOCS, UUID,
  validatePlan, easternToday, addDaysStr, dueKind, signUnsub, verifyUnsub,
  supaConfig, serviceFetch, respond, headerOf
};
