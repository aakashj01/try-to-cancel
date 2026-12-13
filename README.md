# Try to Cancel

A browser game: cancel your Forevr+ subscription as fast as you can. Signing up took one click. Leaving takes nine steps, each one a real cancellation dark pattern:

1. The cancel link hidden in the footer, among decoys ("Cancelled (our podcast)")
2. A security check where Smart Compose™ turns "I want to leave" into "I want to stay 💜"
3. Trick questions ("Cancel the cancellation?") where the big button is sometimes the wrong one
4. Three retention offers, each with a different hidden exit (tiny link, fake ×, dodging button, fine print)
5. A required exit survey whose submit button runs away and whose 2-star ratings become 5 stars
6. Kevin the retention chatbot, who only understands "upgrade" until you ask for a human three times
7. A CAPTCHA: "select every tile that says cancel, spelled correctly"
8. A review page full of pre-ticked boxes, one of them hidden inside the terms
9. A hold-to-cancel button that resets itself halfway

Mistakes never end your run. They cost real seconds on a "processing" screen. The result is a cancellation receipt players can post, a leaderboard (today and all time), and a challenge link ("Priya cancelled in 1:23.4. Think you can beat that?").

## Deploy (about 5 minutes)

You need Node.js 18 or newer and a free Cloudflare account.

```bash
npm install
npm run setup
```

`npm run setup` logs you in to Cloudflare (opens a browser), creates the database, creates the tables, deploys, and points the link-preview tags at your new URL. It prints your live address at the end, something like `https://try-to-cancel.<you>.workers.dev`. You can run it again safely.

Then:

1. **Fill in `public/config.js`**: your X handle, donation links, sponsor details. Anything left empty is hidden. Run `npm run deploy` afterwards.
2. **Optional: use your own domain.** In the Cloudflare dashboard go to Workers & Pages → try-to-cancel → Settings → Domains & Routes and add it. Then run `npm run set-url -- https://your-domain.com` and `npm run deploy`.
3. **Check the preview** by pasting your URL into a draft post on X. You should see the yellow "Cancel anytime.*" card.

<details>
<summary>Deploying by hand instead</summary>

```bash
npx wrangler login
npx wrangler d1 create try-to-cancel          # copy the database_id into wrangler.jsonc
npx wrangler d1 migrations apply DB --remote
npx wrangler deploy
openssl rand -hex 32 | npx wrangler secret put SECRET   # any long random string works
npm run set-url -- https://try-to-cancel.<you>.workers.dev && npx wrangler deploy
```
</details>

## What it costs

Free to start. On Cloudflare's free plan (check their pricing page, these numbers change), the static site is served free without limit, and the API gets 100,000 requests and 100,000 database row writes a day. One full play with a leaderboard entry uses about 5 requests and 6 to 10 row writes, so the free plan covers roughly **10,000 finished games a day**.

If it takes off, upgrade to Workers Paid ($5/month). It includes 10 million requests a month and enough database capacity for millions of games. If you hit the free daily limit before upgrading, the game should keep working; the leaderboard pauses until the limit resets at midnight UTC. That's what the donation buttons are for.

## Leaderboard rules and moderation

- The server keeps the clock. `/api/start` gives out a signed start time, `/api/finish` measures the elapsed time on the server, and `/api/submit` accepts that signed result once. Players can't post a time they didn't play.
- Runs faster than 25 seconds are rejected (set `MIN_MS` as a variable in wrangler to change it). A good human run is around 35 to 45 seconds.
- One entry per name, keeping their best time. Up to 20 submissions per IP per hour. An offensive-name filter catches the obvious stuff.
- Someone can still write a bot that plays at human speed. If junk shows up, delete it from the Cloudflare dashboard (Storage & Databases → D1 → try-to-cancel → Console):

```sql
-- remove one name
DELETE FROM best WHERE name_key = lower('Their Name');
DELETE FROM best_daily WHERE name_key = lower('Their Name');
-- remove anything implausibly fast
DELETE FROM best WHERE ms < 30000;
DELETE FROM best_daily WHERE ms < 30000;
```

The board is cached for 15 seconds, so changes show up shortly after.

## Changing the game

- **Text, jokes, stages:** `public/game.js`. Each stage is one function (`sHome`, `sVerify`, `sSure`, …). Penalty lengths are the `seconds:` values.
- **Rank titles and share text:** `RANKS` and `shareText` in `public/app.js`.
- **Look:** `public/styles.css`. The top half styles the page shell; the bottom half styles the Forevr+ app.
- **Link preview image:** edit `scripts/og-template.html`, then `npm run og-image` (needs Playwright).

## Local development

```bash
cp .dev.vars.example .dev.vars
npm run dev          # http://localhost:8787
npm test             # unit tests for tokens, names, stats
npm run test:e2e     # plays the whole game in a headless browser (needs: npm i -D playwright && npx playwright install chromium)
```

## Files

```
public/            the website (static files, no build step)
  index.html       landing, game and result screens
  game.js          the nine stages
  app.js           leaderboard, results, sharing, receipt image, support links
  config.js        your settings: handle, donations, sponsor, analytics
  styles.css       all styles
src/worker.js      API: /api/board, /api/start, /api/finish, /api/submit
src/lib.js         signing, name checks, stats (unit tested)
migrations/        database tables
scripts/           setup, set-url, og-image
test/              unit and end-to-end tests
```

Forevr+ is fictional. Don't add real company names or logos to the game: parody of a practice is fine, impersonating a brand isn't.
