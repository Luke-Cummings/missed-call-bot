// Shared helpers for the missed-call bot. No outside packages needed.
const crypto = require('crypto');

const env = (name, fallback = '') => (process.env[name] || fallback).trim();

// Turn the request body into a plain object, whatever form it arrives in.
function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return Object.fromEntries(new URLSearchParams(req.body));
  return {};
}

// The full public URL Twilio called. Twilio signs this exact URL.
function publicUrl(req) {
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  return `https://${host}${req.url}`;
}

// Twilio's signature: HMAC-SHA1 of URL + each param name and value (sorted by name), base64.
function signature(authToken, url, params) {
  const data = Object.keys(params).sort().reduce((s, k) => s + k + params[k], url);
  return crypto.createHmac('sha1', authToken).update(Buffer.from(data, 'utf-8')).digest('base64');
}

// True only if the request really came from Twilio.
function isFromTwilio(req, params) {
  const token = env('TWILIO_AUTH_TOKEN');
  const given = req.headers['x-twilio-signature'];
  if (!token || !given) return false;
  const expected = signature(token, publicUrl(req), params);
  const a = Buffer.from(given), b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// A US number we can text back, like +19725551234. Hidden or blocked caller IDs fail this.
const isTextable = (n) => /^\+1\d{10}$/.test(n || '');

async function sendSms(from, to, body) {
  const sid = env('TWILIO_ACCOUNT_SID');
  const token = env('TWILIO_AUTH_TOKEN');
  // A failed text must never break the call, so errors are logged, not thrown.
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64'),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ From: from, To: to, Body: body }).toString(),
    });
    if (!res.ok) console.error('Twilio SMS failed', res.status, await res.text());
    return res.ok;
  } catch (err) {
    console.error('Twilio SMS error', err.message);
    return false;
  }
}

const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function sendTwiml(res, inner) {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/xml');
  res.end(`<?xml version="1.0" encoding="UTF-8"?><Response>${inner}</Response>`);
}

function reject(res) {
  res.statusCode = 403;
  res.end('Forbidden: not signed by Twilio');
}

const nowText = () =>
  new Date().toLocaleString('en-US', { timeZone: env('TIMEZONE', 'America/Chicago'), dateStyle: 'medium', timeStyle: 'short' });

module.exports = { env, readBody, publicUrl, signature, isFromTwilio, isTextable, sendSms, xml, sendTwiml, reject, nowText };
