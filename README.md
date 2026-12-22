# InferWise — Intelligent LLM Cost Optimization & Model Routing Platform

**Smarter Inference. Lower Costs. Better Performance.**

InferWise helps engineers and founders check what they spend on language models. It compares the cost of different models for each task and shows where a change could save money.

[Open InferWise](https://inferwise.vercel.app/) · [Watch the 73-second demo](https://inferwise.vercel.app/demo.mp4) · [Download the MP4](https://raw.githubusercontent.com/dhairyadesai26/LLM-Cost-Optimizer/main/public/demo.mp4)

The calculator, device saves and shared reports work without an account. Paid AI and public email delivery are off. The video shows an earlier local build with a simulated AI reply.

See the [prices and sources](PRICING_SOURCES.md), [quality tiers by task](MODEL_TIERS.md), [AI prompt and limits](PROMPTS.md) and [how the app works](ARCHITECTURE.md).

## Screenshots

The example combines 40,000 chats with 200,000 ticket labels a month. At the rates checked on December 21, the estimated bill falls from $2,888 to $734.55. Try setting the cache hit rate to zero to see how much depends on repeated input. The optional Meterline discount is shown for each task and the whole bill. It stays out of the $2,153.45 monthly saving.

![Monthly cost and savings for two example workloads](docs/screenshots/calculator.png)

<details>
<summary>See the full report and phone layout</summary>

![Savings by change and the top three models for the chat task](docs/screenshots/report.png)

<img src="docs/screenshots/mobile.png" width="320" alt="Editing a chat workload on a phone">

</details>

## Describe your workload

On the live site, open **Describe your workload** and choose **Review offline sample**. Both tasks are filled in ahead of time. Look for the **Inferred** labels, correct any estimates, then choose **Calculate costs**. Cancel to keep your original draft.

With AI enabled, you can enter a description and choose **Review suggestions**. OpenAI receives that text. Leave out keys and private details. The screenshot shows a simulated reply from a local test.

![Reviewing the estimated input length and quality requirement before calculating](docs/screenshots/review.png)

## Share a report

Choose **View full report**, then **Share report** and **Copy link**. Open the link in a private window to see what a teammate gets. They can read the report without signing in. Editing your draft leaves their copy of the inputs alone.

Anyone with the link can see the models, usage, settings and costs. The URL contains the inputs in a compact, readable format. It leaves out names, emails and prompts. Only share figures you are comfortable making public. Links cannot be revoked individually, and estimates can change when prices change.

[Open the public example report](https://inferwise.vercel.app/r/v1_WyIzYmJkNWI3OWU0YmYwOWU3Y2I0ZGFkYWIiLDgwLDIwLDEwMCxbWzAsNDAwMDAsNjAwMCw0NTAsMCwyLDcwLDIwXSxbNCwyMDAwMDAsNTAwLDI0LDEsMSwwLDEwMF1dXQ) to see both workloads. Here is the preview people see when you share it.

<img src="docs/screenshots/preview.png" width="600" alt="Example link preview showing an estimated $2,153.45 in monthly savings">

## Save a report

Open **My reports** and choose **Save report**. Change a token count, then reopen the saved estimate to compare the original with your draft. The list holds up to 20 estimates. Reopening one uses the current price list and leaves your draft alone.

**This device** stores reports in the current browser profile. Anyone who uses that profile can see them. Clearing site data removes them.

**Sign in** opens a separate account list when delivery is enabled. Enter the eight digits from your email in the same browser. No password is needed. The first successful sign-in creates the account. Only reports you explicitly save to the account go into that list. Signing out leaves the local draft and device saves in place.

The second screenshot shows sign-in with a local test mailbox.

<img src="docs/screenshots/library.png" width="300" alt="A monthly estimate saved in this browser"> <img src="docs/screenshots/sign-in.png" width="300" alt="Requesting an email code in the sign-in test">

## Keep a copy by email

Choose **Email report** after seeing the results. When email is off, you get a link to copy. The app asks for no contact details.

With email enabled, only an email address is required. Above $1,000 in monthly savings you can request a call. Below $50 you can sign up for price alerts. The server keeps these choices and contact details private. Booking a meeting and monitoring future prices are separate steps. The screenshot shows the form in a local test.

<img src="docs/screenshots/email.png" width="320" alt="Optional work details and a call request on a phone">

## Quick start

Install Node.js 24 and run these commands from the project folder.

```sh
npm ci
npm run dev
```

Open [localhost on port 3000](http://localhost:3000). The manual calculator needs no environment variables. Choose **Clear example data** to start with your own requests.

Run `npm run check` for lint, TypeScript and unit tests. See [the test guide](TESTS.md) for the browser checks. To try the production build, run `npm run build` followed by `npm start`.

### Set up the Postgres limits

The manual form and public links work on their own. AI and email use Postgres for request limits. Email also needs a private table for report requests.

1. Use an empty Postgres database for InferWise. Copy [the example settings](.env.example) to `.env.local` if you do not already have that file.
2. Open the Neon project and click **Connect**. Pick the branch and database for this app. Leave **Connection pooling** on and copy the [connection string](https://neon.com/docs/connect/connect-from-any-app). Paste the full value starting with `postgresql://` after `DATABASE_URL=` in `.env.local`. Keep the SSL settings. Set `RATE_LIMIT_SECRET` to a random value of at least 32 characters. A password manager can generate one.
3. Run `npm run db:setup` with the same database role that the server will use. This sets up limits, email requests, sign-in and saved reports. Run it again on an existing InferWise database to add the new tables. Existing entries stay in place.

Keep both values on the server. Use the same secret for every instance of the app. It also links verified email addresses to saved reports. Plan a migration before changing it or existing accounts will no longer match.

### Enable AI only when ready for paid requests

Leave `INFERWISE_AI_ENABLED=false` for free local testing. After setting up Postgres, set `OPENAI_API_KEY` to a dedicated key in `.env.local` and set `INFERWISE_AI_ENABLED=true`. Restart the server. Use one budget database for every copy of the app that uses that key.

Each IP can make five requests per ten minutes. The server reserves $0.30 per attempt against a shared $5 limit. That allows 16 attempts per UTC day across all visitors. [See the calculation](PROMPTS.md#why-reserve-30-cents). If a limit is reached, the service is unavailable or a reply fails validation, use the manual form. The local tests use simulated replies. A live OpenAI call is still unverified.

### Optional email sign-in and report delivery

Leave `INFERWISE_EMAIL_ENABLED=false` during local tests. To enable delivery, set `RESEND_API_KEY` and `RESEND_FROM` on the server. Use a plain email address on a [verified Resend domain](https://resend.com/docs/dashboard/domains/introduction). Use `SITE_URL` for the full HTTPS site address or let Vercel supply the production domain. Set `INFERWISE_EMAIL_ENABLED=true` only when you are ready to send real emails.

The server allows three report requests per IP in ten minutes. It saves each request before asking Resend to email the link. If Resend accepts a message, the app says it is queued. Inbox delivery still depends on the mail service.

Sign-in codes and report emails share an app limit of 90 sends per UTC day. A code works once for up to ten minutes. The sign-in tests use local Postgres and a separate test mailbox. See [the account tests](TESTS.md#integrationsigninspects) for the exact command.

### Deploy to Vercel

1. [Import the GitHub repository](https://vercel.com/new) into Vercel. Choose Next.js and the `main` branch. Use the repository root and default build settings. The project uses Node.js 24, matching the tests on GitHub.
2. Add `DATABASE_URL` and `RATE_LIMIT_SECRET` under **Environment Variables** for **Production**. Add the settings above for each service you want to use. Copy only the value of each variable. Vercel cannot read your local `.env.local` file. Leave AI and email off for previews.
3. Keep [Vercel's system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables) enabled so the app can build full image URLs. Leave `SITE_URL` unset for the standard Vercel domain. For a custom domain, set it to the full public address including `https://`.
4. Click **Deploy**. If you changed settings on an existing deployment, [redeploy](https://vercel.com/docs/environment-variables/managing-environment-variables) to apply them.
5. Run `node scripts/check-deployment.ts https://your-public-domain` with the final site address. It checks the app and a shared report without a login. Open a report in a private window as well. A local link only works on the computer running the app.

## Decisions

1. **Start with a worked example.** A blank form asks a visitor to find token counts before they know what they will get. Two sample tasks show the answer straight away. One click clears both so the example stays out of their own bill.
2. **Keep the math in TypeScript.** A person can check each amount against a price list. The cost of this choice is keeping that list up to date. AI only suggests inputs and the visitor gets to correct them.
3. **Compare whole bills.** A cheap input rate can hide expensive output. Pricing every candidate with its own cache and batch rules takes more work, but it can change which model wins.
4. **Count one plan per task.** Moving just the easy requests is a useful first step for a cautious team. The report compares that with a full switch. Adding both savings would count some requests twice.
5. **Keep the contract separate.** Including the 20% discount would make the headline larger, but a team may never sign a contract. Show the extra saving on the remaining bill so they can decide whether the commitment is worth it.
