# Missed-Call Bot

![tests](https://github.com/Luke-Cummings/missed-call-bot/actions/workflows/test.yml/badge.svg)

When a small business misses a call, most callers don't leave a voicemail. They call the next business on Google. This bot texts the caller back within seconds with a booking link, alerts the owner, and takes a voicemail.

**Built with:** Node.js serverless functions on Vercel, Twilio Voice and Messaging webhooks, no outside packages.

## Why I built this
Small shops lose customers every time they're too busy to answer the phone. I wanted to see if a few hundred lines of code could fix that, and learn how real phone systems talk to web servers.

## What I learned
- How webhooks work: Twilio calls my server on every phone event, and my server replies with instructions (TwiML).
- Security: every request is checked with Twilio's HMAC-SHA1 signature, so fake requests get a 403. I verified my signature code against Twilio's official library.
- Failure handling: if a text fails, the caller still reaches voicemail instead of hearing an error.
- A real bug I caught: in a "keep your number" setup, the shop's phone forwards unanswered calls to the bot. If the bot rang the owner again, the call would loop forever. `RING_OWNER=no` fixes that, and a test covers it.
- Testing: `test.js` runs 9 checks with fake Twilio requests and no network, and GitHub Actions runs them on Node 20, 22 and 24 on every push.
- US texting rules: carriers block texts from numbers that aren't registered (A2P 10DLC).

## How it works

When someone calls and nobody picks up:
1. The caller gets a text within seconds: "Hi, this is Lucent Studios. Sorry we missed your call! Book here: …"
2. The owner gets a text: "Missed call from +1… They just got your text-back."
3. The caller can leave a voicemail, and the owner gets a text with the link.

If the owner answers, nothing is sent. If the caller's number is hidden, only the owner is alerted.

## What's in here

| File | What it does |
|---|---|
| `api/voice.js` | A call comes in, so it rings the owner's phone for 15 seconds, or skips that in forwarding setups |
| `api/after-dial.js` | Ringing stopped. Answered: nothing. Missed: sends the texts, starts voicemail |
| `api/voicemail.js` | Texts the owner the voicemail link |
| `lib/twilio.js` | Shared helpers, including the check that blocks fake requests |
| `test.js` | Self-test. Run `node test.js`. Needs no internet, account or phone number |

## Part 1: get it online (free, no phone number needed)

On Windows use **PowerShell**. On a Mac use **Terminal** and `~/Documents/...` paths.

1. Check Node.js: `node -v` should show v20 to v24. If not, install Node 24 from nodejs.org (n8n, used later, does not support newer versions yet), then close and reopen PowerShell.
2. Go to the folder: `cd $HOME\Documents\money-plan\missed-call-bot`
3. Test it: `node test.js` should end with **all checks passed (9)**.
4. Log in to Vercel: `npx vercel login`, then pick Continue with GitHub.
5. Deploy: `npx vercel --prod`. Answer **y** to "Set up and deploy", pick your account, answer **n** to "Link to existing project", and press Enter for the rest. Then on vercel.com open the project and copy the short address under **Domains** (like `https://missed-call-bot-abc.vercel.app`). Use that as YOUR-URL everywhere. Don't use the longer link the terminal prints: Vercel locks it behind a login, so Twilio can't reach it.
6. On vercel.com, open the project, then **Settings → Environment Variables**. Add:

   | Name | Value |
   |---|---|
   | `TWILIO_ACCOUNT_SID` | Twilio Console home page (starts with AC) |
   | `TWILIO_AUTH_TOKEN` | Twilio Console home page |
   | `OWNER_PHONE` | The phone that should ring, like `+19725551234` |
   | `BUSINESS_NAME` | The name in the text, like `Lucent Studios` |
   | `BOOKING_LINK` | `https://cal.com/lucentstudios/15-minute-call` |

   Optional: `RING_SECONDS` (default 15), `RING_OWNER` (`no` for forwarding setups, see below), `TIMEZONE` (default America/Chicago).
7. Run `npx vercel --prod` again so the variables take effect.
8. Check it's live: `curl.exe -X POST https://YOUR-URL/api/voice` (on a Mac, use `curl` without `.exe`). It should answer **Forbidden: not signed by Twilio**. That means the bot is online and blocking fake requests.

## Part 2: connect a real number (costs money)

New Twilio trial accounts can't buy their own number, so this part needs an upgraded (paid) account.

1. Upgrade Twilio and buy a US local number with Voice + SMS.
2. Open the number. Under **Voice configuration → A call comes in**, choose **Webhook**, enter `https://YOUR-URL/api/voice`, choose **HTTP POST**, and save.
3. Register for texting (A2P 10DLC). Pick Sole Proprietor if you have no EIN. US carriers block texts from unregistered numbers, so **calls and voicemail work right away, but texts start only after approval** (up to about 5 business days).
4. Optional safety net: under **Primary handler fails**, point to a TwiML Bin containing `<Response><Dial>+1OWNERCELL</Dial></Response>`. Then calls still reach the owner if the bot is ever down.

## Two ways to set it up for a shop

- **New number (simplest):** the shop gives out the Twilio number. The bot rings the owner's cell. Leave `RING_OWNER` unset.
- **Keep their number (most shops want this):** on the shop's own phone, turn on "forward when unanswered" to the Twilio number, then set `RING_OWNER` = `no`. The owner's phone already rang, so the bot goes straight to the text-back. Without this setting the call would ring the owner again and loop.

## Test with a real call

Call the Twilio number from a different phone and let it ring without answering.

- After about 15 seconds you hear "Sorry we missed your call…". Leave a short voicemail.
- Once texting is approved, the calling phone gets the text-back, and the owner gets an alert and the voicemail link.

## If something goes wrong

- **The curl check says "Authentication Required":** you used the long deployment link. Use the short address under **Domains** in Vercel.
- **Nothing happens and the call goes to your own voicemail:** your phone's voicemail answered before 15 seconds. Set `RING_SECONDS` to `10` and redeploy.
- **Twilio's logs show 403 or error 11200:** the webhook URL in Twilio doesn't exactly match your Vercel URL. Copy it again, including `https://` and `/api/voice`. Logs are under **Monitor → Logs** in the Twilio Console.
- **Twilio's logs show error 30034:** texting registration isn't approved yet.
- **The voicemail link asks for a password:** your account protects recordings (a good thing). Listen in the Twilio Console under **Monitor → Logs → Calls** instead.
- **"running scripts is disabled" in PowerShell:** run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, type `Y`, then try again.

## Before using it for a paying shop

- Client work needs a paid Vercel plan (Hobby is non-commercial) and the shop's own texting registration.
- For each shop, copy this folder, rename it after the shop, and deploy it as its own Vercel project with that shop's details.
