# Launch kit

## Before you post

- [ ] `npm run setup` done, and the site loads on your phone
- [ ] `public/config.js` filled in: your X handle, at least one donation link, then `npm run deploy`
- [ ] Link preview checked: paste the URL into a draft post on X and look for the yellow card
- [ ] Play it 3 to 4 times yourself, so the leaderboard isn't empty and you have a time to brag about
- [ ] Ask 3 to 5 friends to play and post their receipt in the first hour. Early replies help the post spread.

## How to post it

Posts with outside links are widely reported to get less reach on X than posts without. So put the hook and a video in the post, and the link in the first reply.

**The video:** a 20 to 40 second vertical screen recording from your phone. The funniest beats, in order:
1. Typing "I want to leave" and watching it turn into "I want to stay 💜"
2. Tapping the × on an offer, which turns out to be the Accept button
3. Kevin the chatbot: "Did you mean 'Upgrade my membership'? 😊"
4. The hold button hitting 55% and resetting: "Still there?"
5. The CANCELLED stamp slamming down on the receipt

## Post copy

Pick one, or rewrite in your own voice. Your voice beats these.

> I made a game where you try to cancel a subscription.
>
> Signing up takes one click. Leaving takes 9 steps, a chatbot named Kevin, and a button that runs away from you.
>
> My best is 0:XX. Link below 👇

> Every subscription cancellation flow, turned into a speedrun.
>
> Fake × buttons, a "Cancel the cancellation?" popup, pre-ticked boxes hidden in the terms. All real dark patterns.
>
> Beat my 0:XX 👇

> What's the most annoying subscription you've ever tried to cancel?
>
> I put every trick they use into one game. Fastest time wins.

**First reply:** `Play here (free, no sign-up): https://your-url` plus your own receipt image.

**Follow-ups over the next days:**
- Repost the fastest receipts people share. It credits them and keeps the thread alive.
- "Today's leaderboard" screenshot posts.
- "47% of players fell for the fake × button" style stats. Count these by hand from replies and receipts; the site doesn't track them yet.
- Reply to big posts complaining about a cancellation with a short "I made a game about exactly this". Only where it fits the conversation. Don't spam.

Don't name or tag real companies in the post as if they made it or endorse it. Talking about "subscriptions" in general keeps you clear of trouble.

## Making money from it

### Already built (turn on in `public/config.js`)

| What | Where it shows | Notes |
|---|---|---|
| Donations | "Support the game" in the top bar, and a card after every finish | Add Ko-fi, Buy Me a Coffee, a Stripe Payment Link or PayPal.me. The copy jokes that it's a one-time tip with nothing to cancel. |
| Sponsor slot | Landing page and result page | With no sponsor set, it shows "Sponsor this game" linking to your email. |
| Newsletter link | Under the donation buttons | Most useful long term: it lets you reach players again for the next game. |
| Merch link | Under the donation buttons | A print-on-demand "I cancelled" shirt. |
| "via @you" on every share | Every post made from the share button | Grows your account, which is the real asset. |

### Ideas worth doing next

1. **Sell the sponsor slot to the obvious buyers.** Subscription trackers, budgeting apps, banks and cards that offer easy cancellation. Every player is thinking about unwanted subscriptions at that exact moment. Pitch them a flat fee per week, with your traffic numbers from Cloudflare Web Analytics.
2. **A sequel series.** "Try to Unsubscribe" (email), "Try to Delete Your Account", "Try to Reach a Human" (phone menu). Each launch reuses the audience and the sponsor relationships.
3. **Supporter badge.** A ★ next to donors' names on the leaderboard. Ko-fi and Buy Me a Coffee can notify a URL when someone pays; that's a small addition to the Worker.
4. **Licensing to UX teams and schools.** Design teams and courses teach dark patterns. Offer a version with a short explainer after each stage, or run a workshop around it.
5. **Ads**, last. Ad networks pay little for short viral spikes, need approval, and look odd on a game making fun of manipulative design. Try sponsors first.
