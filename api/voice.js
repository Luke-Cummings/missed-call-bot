// Step 1: someone calls the Twilio number.
// Normal setup: we ring the owner's phone. When that ring ends, Twilio calls /api/after-dial.
// Forwarding setup (RING_OWNER=no): the shop's own phone already rang and forwarded the call here,
// so we skip ringing again (that would loop) and go straight to the text-back.
const { env, readBody, isFromTwilio, sendTwiml, reject, xml } = require('../lib/twilio');

module.exports = async (req, res) => {
  const p = readBody(req);
  if (!isFromTwilio(req, p)) return reject(res);

  if (env('RING_OWNER').toLowerCase() === 'no') {
    return sendTwiml(res, '<Redirect method="POST">/api/after-dial</Redirect>');
  }

  const owner = env('OWNER_PHONE');
  // 15 seconds is shorter than most phone voicemail, so the bot gets the call before the owner's voicemail does.
  const seconds = env('RING_SECONDS', '15');
  sendTwiml(res, `<Dial timeout="${xml(seconds)}" action="/api/after-dial" method="POST">${xml(owner)}</Dial>`);
};
