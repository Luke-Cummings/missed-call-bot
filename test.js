// Quick self-test. Run: node test.js
// It fakes Twilio's requests and catches the texts instead of sending them. No internet or account needed.
const assert = require('assert');
const { signature } = require('./lib/twilio');

process.env.TWILIO_ACCOUNT_SID = 'ACtest';
process.env.TWILIO_AUTH_TOKEN = 'test-token';
process.env.OWNER_PHONE = '+19725550100';
process.env.BUSINESS_NAME = 'Apex Detailing';
process.env.BOOKING_LINK = 'https://cal.com/example';

const sent = [];
global.fetch = async (url, opts) => {
  const b = Object.fromEntries(new URLSearchParams(opts.body));
  sent.push(b);
  return { ok: true, text: async () => '' };
};

const HOST = 'bot.example.com';
async function call(handler, path, params, { badSig = false } = {}) {
  const sig = signature('test-token', `https://${HOST}${path}`, params);
  const req = { url: path, body: params, headers: { host: HOST, 'x-twilio-signature': badSig ? 'nope' : sig } };
  const res = { statusCode: 0, headers: {}, body: '', setHeader(k, v) { this.headers[k] = v; }, end(s = '') { this.body = s; } };
  await handler(req, res);
  return res;
}

const voice = require('./api/voice');
const afterDial = require('./api/after-dial');
const voicemail = require('./api/voicemail');
const TW = '+14695550199', CALLER = '+12145550123';
let passed = 0;
const ok = (name) => { passed++; console.log('  ok  ' + name); };

(async () => {
  let r = await call(voice, '/api/voice', { From: CALLER, To: TW });
  assert.equal(r.statusCode, 200);
  assert.match(r.body, /<Dial timeout="15" action="\/api\/after-dial"[^>]*>\+19725550100<\/Dial>/);
  ok('incoming call rings the owner');

  process.env.RING_OWNER = 'no';
  r = await call(voice, '/api/voice', { From: CALLER, To: TW });
  assert.match(r.body, /<Redirect method="POST">\/api\/after-dial<\/Redirect>/);
  delete process.env.RING_OWNER;
  ok('forwarding setup (RING_OWNER=no) skips ringing and goes straight to the text-back');

  r = await call(voice, '/api/voice', { From: CALLER, To: TW }, { badSig: true });
  assert.equal(r.statusCode, 403);
  ok('fake requests (bad signature) are blocked');

  sent.length = 0;
  r = await call(afterDial, '/api/after-dial', { From: CALLER, To: TW, DialCallStatus: 'completed' });
  assert.match(r.body, /<Hangup\/>/);
  assert.equal(sent.length, 0);
  ok('answered call: no texts');

  sent.length = 0;
  r = await call(afterDial, '/api/after-dial', { From: CALLER, To: TW, DialCallStatus: 'no-answer' });
  assert.equal(sent.length, 2);
  assert.equal(sent[0].To, CALLER); assert.equal(sent[0].From, TW);
  assert.match(sent[0].Body, /Apex Detailing.*https:\/\/cal\.com\/example.*Reply STOP/);
  assert.equal(sent[1].To, '+19725550100');
  assert.match(r.body, /<Record /);
  ok('missed call: caller gets text-back, owner gets alert, voicemail starts');

  sent.length = 0;
  await call(afterDial, '/api/after-dial', { From: 'anonymous', To: TW, DialCallStatus: 'no-answer' });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].To, '+19725550100');
  ok('hidden caller: owner alert only');

  sent.length = 0;
  const vmPath = '/api/voicemail?n=' + encodeURIComponent(TW);
  r = await call(voicemail, vmPath, { RecordingStatus: 'completed', RecordingUrl: 'https://api.twilio.com/rec/RE1', RecordingDuration: '12' });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].From, TW);
  assert.match(sent[0].Body, /New voicemail \(12s\): https:\/\/api\.twilio\.com\/rec\/RE1\.mp3/);
  ok('voicemail: owner gets the recording link');

  const realFetch = global.fetch;
  global.fetch = async () => { throw new Error('network down'); };
  const origErr = console.error; console.error = () => {};
  r = await call(afterDial, '/api/after-dial', { From: CALLER, To: TW, DialCallStatus: 'no-answer' });
  console.error = origErr; global.fetch = realFetch;
  assert.equal(r.statusCode, 200);
  assert.match(r.body, /<Record /);
  ok('if texting fails, the caller still gets the voicemail');

  r = await call(voicemail, '/api/voicemail', { RecordingUrl: 'https://api.twilio.com/rec/RE1' });
  assert.match(r.body, /<Hangup\/>/);
  ok('after the voicemail the call ends');

  console.log(`\nall checks passed (${passed})`);
})().catch((e) => { console.error('\nFAILED:', e.message); process.exit(1); });
