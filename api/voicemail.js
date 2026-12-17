// Step 3: voicemail.
// Twilio calls this twice: once when the caller hangs up (we end the call),
// and once when the recording is ready (it has RecordingStatus; we text the owner the link).
const { env, readBody, isFromTwilio, sendSms, sendTwiml, reject } = require('../lib/twilio');

module.exports = async (req, res) => {
  const p = readBody(req);
  if (!isFromTwilio(req, p)) return reject(res);

  if (p.RecordingStatus === 'completed' && p.RecordingUrl) {
    const seconds = p.RecordingDuration ? ` (${p.RecordingDuration}s)` : '';
    // Recording callbacks don't say which number was called, so after-dial puts it in the URL as ?n=
    const from = new URL(req.url, 'https://x').searchParams.get('n') || env('TWILIO_NUMBER');
    if (from) await sendSms(from, env('OWNER_PHONE'), `New voicemail${seconds}: ${p.RecordingUrl}.mp3`);
    res.statusCode = 204;
    return res.end();
  }
  sendTwiml(res, '<Hangup/>');
};
