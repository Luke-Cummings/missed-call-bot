// Step 2: the owner's phone stopped ringing.
// Answered: do nothing. Missed: text the caller, alert the owner, take a voicemail.
const { env, readBody, isFromTwilio, isTextable, sendSms, sendTwiml, reject, xml, nowText } = require('../lib/twilio');

const ANSWERED = ['completed', 'answered'];

module.exports = async (req, res) => {
  const p = readBody(req);
  if (!isFromTwilio(req, p)) return reject(res);

  if (ANSWERED.includes(p.DialCallStatus)) return sendTwiml(res, '<Hangup/>');

  const business = env('BUSINESS_NAME', 'our shop');
  const link = env('BOOKING_LINK');
  const owner = env('OWNER_PHONE');
  const ourNumber = p.To; // the Twilio number they called
  const caller = p.From;
  const texts = [];

  if (isTextable(caller)) {
    const msg = `Hi, this is ${business}. Sorry we missed your call!` +
      (link ? ` Book here: ${link}` : '') +
      ` or reply here and we'll get right back to you. Reply STOP to opt out.`;
    texts.push(sendSms(ourNumber, caller, msg));
    texts.push(sendSms(ourNumber, owner, `Missed call from ${caller} at ${nowText()}. They just got your text-back.`));
  } else {
    texts.push(sendSms(ourNumber, owner, `Missed call from a hidden number at ${nowText()}. No text sent.`));
  }
  await Promise.all(texts);

  sendTwiml(res,
    `<Say>Sorry we missed your call at ${xml(business)}. Leave a message after the beep.</Say>` +
    `<Record maxLength="120" playBeep="true" action="/api/voicemail" recordingStatusCallback="${xml('/api/voicemail?n=' + encodeURIComponent(ourNumber || ''))}" recordingStatusCallbackMethod="POST"/>`);
};
