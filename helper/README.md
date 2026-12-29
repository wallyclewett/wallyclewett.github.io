# The feedback helper

Not live yet. It's a small program for a free cloud account. The website's "Send feedback" card posts to it, and it files each report as an issue in a private repository.

It keeps only what it expects: the activity, spot on or not quite, what we'd said, and any words or email the sender chose to add. It makes those words harmless, and stores nothing itself. If GitHub is down it says so, and the sender's browser tries again later.

It stops at 100 reports a day, and slows a rush at 20 a minute. Both are a little loose. Cloudflare can run several copies of it at once, and each counts its own minute. If a flood hits them all together, each copy can file up to 20 more before the day's count catches up.

The website and the TV app never need it. If it stops, they carry on.

| File | What it does |
|---|---|
| `feedback.js` | Checks a report and writes it up |
| `helper.js` | The front door |
| `cloudflare.js` | Fits it to Cloudflare |
| `../wrangler.jsonc` | Cloudflare's settings, which have to be at the top of the repository |
| `timer.js`, `answers.js` | For later: work out one small file for a Watch, widgets or the menu bar |
| `test.mjs` | Tries it all on a made-up day, with a pretend GitHub |

Test it with `node helper/test.mjs`. Nothing leaves your computer.

## To put it live

`helper/` and `wrangler.jsonc` need to be on `main` first, because that's the branch Cloudflare runs. The rest is clicks in a browser.

1. **The list.** Open [this new repository](https://github.com/new?name=wally-feedback&visibility=private), already filled in, and select **Create repository**.
2. **The key.** Open [this new key](https://github.com/settings/personal-access-tokens/new?name=Wally+feedback&expires_in=366&issues=write), also filled in. Under **Repository access**, choose **Only select repositories**, then `wally-feedback`. Select **Generate token** and copy it, because GitHub shows it once.
3. **The helper.** [Sign up to Cloudflare](https://dash.cloudflare.com/sign-up/workers-and-pages) and confirm your email. On [**Workers & Pages**](https://dash.cloudflare.com/?to=/:account/workers-and-pages), select **Create application**, then **GitHub**. When GitHub asks, choose **Only select repositories**, then `wallyclewett.github.io`. Pick it in Cloudflare too, name the project `wally-helper`, leave the rest, and select **Save and Deploy**.
4. **The secret.** Open the helper's **Settings**. Under **Variables and Secrets**, select **Add**. Choose **Secret**, name it `KEY`, paste the key, and select **Deploy**. Later updates leave it alone.
5. **The updates.** In **Settings**, under **Build**, set the include paths in **Build watch paths** to `helper/*, wallyweather/beaches.js, wrangler.jsonc`. Then changes to the website leave the helper alone. Under **Branch control**, clear **Enable Preview Builds**.
6. **The switch.** The **Domains** tab shows the helper's address as **Worker URL**. Open it: `{"error":"nothing here"}` means it's running. In `wallyweather/feedback.js`, set `HELPER` to `https://`, that address, then `/feedback`, and release the page.

Then send some feedback yourself. "Thanks. That helps." means it's in the list. "It'll go as soon as it can" means it's still in your browser, so check the key.

Cloudflare changes its screens often, and its own guides disagree on a few names. **Save and Deploy** may just say **Deploy**, **Add** may say **Add variable**, and **Build** may say **Builds**.

### Good to know

- **The key** goes straight from GitHub into Cloudflare. Never put it in this repository, which is public. Don't put it under **Build** either, because the helper can't see it there.
- **It lasts a year**, so set a reminder. If it runs out or leaks, delete it on GitHub, make another the same way, and replace `KEY` with it where step 4 put it. Until then, reports wait in people's browsers.
- **The address** looks like `wally-helper.something.workers.dev`. It isn't a secret, but Cloudflare makes up the middle part and anyone can read it. To change it, select **Change** next to **Your subdomain** on **Workers & Pages**, before step 6.
- **Logs** are off, because Cloudflare's would keep each sender's internet address for up to a week. `wrangler.jsonc` sees to that.
- **The free plan** takes [100,000 requests a day](https://developers.cloudflare.com/workers/platform/limits/#daily-requests). After that Cloudflare turns everyone away until 10 am Queensland time, and reports wait in people's browsers. It also allows each report 10 ms of computing. From a cold start one usually takes 6 to 8 ms, and now and then 12, on a 2.1 GHz server. Cloudflare forgives the odd one over, but there isn't much to spare.

## Later: answers for small screens

`timer.js` fetches the weather once, runs the page's own rules, and keeps one small file, `/now.json`, good to the end of tomorrow. The plan was to run it here every ten minutes. It's written and tested, but it's too much for Cloudflare's free plan, so `cloudflare.js` leaves it out.

The free plan allows [10 ms of computing](https://developers.cloudflare.com/workers/platform/limits/#cpu-time) for each request, and the same for each timed run. Working out the answers takes about 85 ms the first time and 26 ms once warmed up, on the same server. A run every ten minutes is likely to be a first time.

Two things would fit:

- **GitHub Actions, free.** GitHub runs timed jobs at [no charge for a public repository](https://docs.github.com/en/billing/concepts/product-billing/github-actions). They can [start late](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) when GitHub is busy, and they stop after 60 days with no activity in the repository.
- **Cloudflare's paid plan**, [from US$5 a month](https://developers.cloudflare.com/workers/platform/pricing/). It allows 30 seconds a run. `cloudflare.js` would need a timer, and a shelf such as Workers KV.
